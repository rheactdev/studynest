import { createReadStream, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import mime from 'mime'
import {
  getExistingCourseFile,
  isIgnoredName,
  relativeToCoursesDir,
  resolveCourseRelativePath,
} from './paths'

export const videoExtensions = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v'])

const maxLessonNotesBytes = 512 * 1024

export type StreamResult =
  | { status: 200 | 206; body: ReadableStream<Uint8Array>; headers: Headers }
  | { status: 404 | 416; body: string; headers?: Headers }

function contentTypeFor(filePath: string) {
  return mime.getType(filePath) || 'application/octet-stream'
}

function encodeAttachmentName(name: string) {
  return encodeURIComponent(name).replace(/['()]/g, escape).replaceAll('*', '%2A')
}

export function streamCourseFile(relativePath: string, rangeHeader: string | null): StreamResult {
  const file = getExistingCourseFile(relativePath)
  if (!file) return { status: 404, body: 'Not found' }

  const fileSize = file.stats.size
  const headers = new Headers({
    'Accept-Ranges': 'bytes',
    'Content-Type': contentTypeFor(file.absolutePath),
  })

  if (!rangeHeader) {
    headers.set('Content-Length', String(fileSize))
    return {
      status: 200,
      body: Readable.toWeb(createReadStream(file.absolutePath)) as ReadableStream<Uint8Array>,
      headers,
    }
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader)
  if (!match) {
    headers.set('Content-Range', `bytes */${fileSize}`)
    return { status: 416, body: 'Invalid range', headers }
  }

  const [, startText, endText] = match
  let start = startText ? Number(startText) : 0
  let end = endText ? Number(endText) : fileSize - 1

  if (!startText && endText) {
    const suffixLength = Number(endText)
    start = Math.max(fileSize - suffixLength, 0)
    end = fileSize - 1
  }

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    start >= fileSize
  ) {
    headers.set('Content-Range', `bytes */${fileSize}`)
    return { status: 416, body: 'Invalid range', headers }
  }

  end = Math.min(end, fileSize - 1)
  headers.set('Content-Range', `bytes ${start}-${end}/${fileSize}`)
  headers.set('Content-Length', String(end - start + 1))

  return {
    status: 206,
    body: Readable.toWeb(
      createReadStream(file.absolutePath, { start, end }),
    ) as ReadableStream<Uint8Array>,
    headers,
  }
}

export function downloadCourseFile(relativePath: string, filename?: string) {
  const file = getExistingCourseFile(relativePath)
  if (!file) return null

  const downloadName = filename || path.basename(file.absolutePath)
  const headers = new Headers({
    'Content-Disposition': `attachment; filename="${downloadName.replaceAll('"', '')}"; filename*=UTF-8''${encodeAttachmentName(downloadName)}`,
    'Content-Length': String(file.stats.size),
    'Content-Type': contentTypeFor(file.absolutePath),
  })

  return {
    body: Readable.toWeb(createReadStream(file.absolutePath)) as ReadableStream<Uint8Array>,
    headers,
  }
}

export function serveCourseFile(relativePath: string) {
  const file = getExistingCourseFile(relativePath)
  if (!file) return null

  return {
    body: Readable.toWeb(createReadStream(file.absolutePath)) as ReadableStream<Uint8Array>,
    headers: new Headers({
      'Content-Length': String(file.stats.size),
      'Content-Type': contentTypeFor(file.absolutePath),
    }),
  }
}

export function findMatchingVttPath(relativePath: string) {
  const parsedPath = path.parse(relativePath)
  const exactVttPath = `${path.join(parsedPath.dir, parsedPath.name)}.vtt`

  if (getExistingCourseFile(exactVttPath)) return exactVttPath

  const directory = resolveCourseRelativePath(parsedPath.dir)
  if (!directory) return null

  const baseName = parsedPath.name.toLowerCase()
  const matches = safeReadDirectory(directory)
    .filter((entry) => {
      const entryName = entry.name.toLowerCase()
      return entry.isFile() && entryName.startsWith(`${baseName}.`) && entryName.endsWith('.vtt')
    })
    .sort((a, b) => {
      const aName = a.name.toLowerCase()
      const bName = b.name.toLowerCase()
      if (aName.endsWith('.en.vtt')) return -1
      if (bName.endsWith('.en.vtt')) return 1
      return aName.localeCompare(bName, undefined, { numeric: true })
    })

  return matches[0] ? relativeToCoursesDir(path.join(directory, matches[0].name)) : null
}

export function serveMatchingVttFile(relativePath: string) {
  const vttPath = findMatchingVttPath(relativePath)
  return vttPath ? serveCourseFile(vttPath) : null
}

// A lesson's notes are a .md file beside its video. When the folder holds one video, every .md
// there belongs to it; otherwise a .md belongs to the video whose name it starts with, so
// "01 - Intro - notes.md" goes to "01 - Intro.mp4".
export function findLessonNotesPath(lessonRelativePath: string) {
  const parsedLesson = path.parse(lessonRelativePath)
  const directory = resolveCourseRelativePath(parsedLesson.dir)
  if (!directory) return null

  const files = safeReadDirectory(directory).filter(
    (entry) => entry.isFile() && !isIgnoredName(entry.name),
  )
  const videoNames = files
    .filter((entry) => videoExtensions.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => path.parse(entry.name).name.toLowerCase())
  const lessonName = parsedLesson.name.toLowerCase()

  const notes = files
    .filter((entry) => {
      if (path.extname(entry.name).toLowerCase() !== '.md') return false
      if (videoNames.length === 1) return true

      const notesName = entry.name.toLowerCase()
      const ownerName = videoNames
        .filter((videoName) => notesName.startsWith(videoName))
        .sort((a, b) => b.length - a.length)[0]
      return ownerName === lessonName
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

  return notes[0] ? relativeToCoursesDir(path.join(directory, notes[0].name)) : null
}

// Notes exported from Class101 start with the lesson title, a line naming the course with an
// "Open on Class101" link, and often a rule. The page already shows the title, so that header
// is dropped. Anything after it, such as an attachments list, is kept.
const class101HeaderPattern =
  /^\s*(?:# [^\n]*\n\s*)?[^\n]*\[Open on Class101\]\([^\n]*(?:\n|$)\s*(?:-{3,}[ \t]*(?:\n|$))?/

export function stripClass101Header(markdown: string) {
  return markdown.replace(/\r\n?/g, '\n').replace(class101HeaderPattern, '').trim()
}

export function readLessonNotes(lessonRelativePath: string) {
  const notesPath = findLessonNotesPath(lessonRelativePath)
  const file = notesPath ? getExistingCourseFile(notesPath) : null
  if (!file || file.stats.size > maxLessonNotesBytes) return null

  try {
    return stripClass101Header(readFileSync(file.absolutePath, 'utf8')) || null
  } catch {
    return null
  }
}

function safeReadDirectory(directory: string) {
  try {
    return readdirSync(directory, { withFileTypes: true })
  } catch {
    return []
  }
}
