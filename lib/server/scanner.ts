import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { getServerConfig } from './config'
import { getDb } from './db'
import { videoExtensions } from './media'
import { isIgnoredName, normalizeRelativePath, relativeToCoursesDir } from './paths'
import { parseTagsJson, uniqueTags } from './tags'
import type {
  CourseMetadata,
  CourseRecord,
  LessonRecord,
  ScanSummary,
  SectionRecord,
} from './types'

// Matches "01. Title", "01 Title", "01 - Title" and "01_Title".
const numberedNamePattern = /^(\d+)(?:\s*[._-]\s*|\s+)(.+)$/
const courseAttachmentPattern = /^(\d+)-(\d+)/
const leadingNumberPattern = /^(\d+)(?:\.\s*|\s+|-|_)?(.+)?$/
const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'])

// Videos in a numbered lesson folder ("01 Section/02 Lesson/04 - Title.mp4") are indexed
// by folder number, then file number, so they stay unique within the section and sort
// by folder.
const nestedLessonIndexStride = 1000

type LessonFile = {
  absolutePath: string
  fileNumber: number
  lessonIndex: number
  title: string
}

type CourseCandidate = {
  courseRoot: string
  folderName: string
  // Null for a course that sits directly in the courses folder, outside an instructor folder.
  instructorName: string | null
}

type AttachmentTarget = {
  section: SectionRecord
  lesson: LessonRecord | undefined
  attachmentIndex: number | null
}

function listVisibleEntries(directory: string) {
  if (!existsSync(directory)) return []

  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => !isIgnoredName(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

function readMetadata(courseRoot: string, errors: string[]) {
  const metadataPath = path.join(courseRoot, 'metadata.json')
  if (!existsSync(metadataPath)) return {}

  try {
    return JSON.parse(readFileSync(metadataPath, 'utf8')) as CourseMetadata
  } catch (error) {
    errors.push(`Invalid metadata.json at ${metadataPath}: ${String(error)}`)
    return {}
  }
}

function stringField(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function tagsField(value: unknown) {
  if (!Array.isArray(value)) return []

  return value
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

function mergedCourseTags(rootPath: string, metadataTags: string[]) {
  const existing = getDb()
    .prepare('SELECT tags_json FROM courses WHERE root_path = ?')
    .get(rootPath) as Pick<CourseRecord, 'tags_json'> | undefined

  return uniqueTags([...parseTagsJson(existing?.tags_json), ...metadataTags])
}

function slugify(value: string) {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug || 'course'
}

function uniqueSlug(baseSlug: string, rootPath: string) {
  const db = getDb()
  const existing = db
    .prepare('SELECT slug FROM courses WHERE slug = ? AND root_path = ?')
    .get(baseSlug, rootPath) as Pick<CourseRecord, 'slug'> | undefined
  if (existing) return baseSlug

  let slug = baseSlug
  let counter = 2
  while (db.prepare('SELECT id FROM courses WHERE slug = ?').get(slug)) {
    slug = `${baseSlug}-${counter}`
    counter += 1
  }

  return slug
}

function hasSectionFolders(directory: string) {
  return listVisibleEntries(directory).some(
    (entry) => entry.isDirectory() && numberedNamePattern.test(entry.name),
  )
}

function lessonFilesIn(directory: string, indexFor: (fileNumber: number) => number) {
  return listVisibleEntries(directory).flatMap((entry): LessonFile[] => {
    if (!entry.isFile()) return []

    const parsedName = path.parse(entry.name)
    if (!videoExtensions.has(parsedName.ext.toLowerCase())) return []

    const match = numberedNamePattern.exec(parsedName.name)
    if (!match) return []

    const fileNumber = Number(match[1])
    return [
      {
        absolutePath: path.join(directory, entry.name),
        fileNumber,
        lessonIndex: indexFor(fileNumber),
        title: match[2].trim(),
      },
    ]
  })
}

function isLessonSidecarAttachment(absolutePath: string) {
  const extension = path.extname(absolutePath).toLowerCase()
  return !videoExtensions.has(extension) && extension !== '.vtt'
}

function lessonFileForSidecar(lessonFiles: LessonFile[], lessonFolder: string, sidecar: string) {
  if (lessonFiles.length === 1) return lessonFiles[0]

  const [firstSegment] = normalizeRelativePath(path.relative(lessonFolder, sidecar)).split('/')
  const match = leadingNumberPattern.exec(firstSegment)
  if (!match) return undefined

  return lessonFiles.find((lessonFile) => lessonFile.fileNumber === Number(match[1]))
}

function hasLessonVideos(directory: string) {
  return lessonFilesIn(directory, (fileNumber) => fileNumber).length > 0
}

// A section holds lesson videos itself, or in numbered lesson folders one level down.
function hasLessons(sectionRoot: string) {
  return (
    hasLessonVideos(sectionRoot) ||
    listVisibleEntries(sectionRoot).some(
      (entry) =>
        entry.isDirectory() &&
        numberedNamePattern.test(entry.name) &&
        hasLessonVideos(path.join(sectionRoot, entry.name)),
    )
  )
}

// A folder directly in the courses folder is a course of its own when it has a metadata.json
// or a numbered section with lessons in it. Otherwise it is an instructor folder of courses.
//
// The layout alone can't tell an instructor whose course folders are numbered
// ("Instructor/01 Course/01 Section/01 Lesson.mp4") from a course with lesson folders
// ("Course/01 Section/01 Lesson/01 Lesson.mp4"), so that reads as one course unless a
// metadata.json in a course folder marks it as an instructor folder.
function isCourseFolder(directory: string) {
  if (existsSync(path.join(directory, 'metadata.json'))) return true

  const folders = listVisibleEntries(directory).filter((entry) => entry.isDirectory())
  if (folders.some((entry) => existsSync(path.join(directory, entry.name, 'metadata.json')))) {
    return false
  }

  return folders.some(
    (entry) => numberedNamePattern.test(entry.name) && hasLessons(path.join(directory, entry.name)),
  )
}

function discoverCourseCandidates(coursesDir: string): CourseCandidate[] {
  const candidates: CourseCandidate[] = []

  for (const folderEntry of listVisibleEntries(coursesDir)) {
    if (!folderEntry.isDirectory()) continue

    const folderRoot = path.join(coursesDir, folderEntry.name)

    if (isCourseFolder(folderRoot)) {
      candidates.push({
        courseRoot: folderRoot,
        folderName: folderEntry.name,
        instructorName: null,
      })
      continue
    }

    for (const courseEntry of listVisibleEntries(folderRoot)) {
      if (!courseEntry.isDirectory()) continue

      const courseRoot = path.join(folderRoot, courseEntry.name)
      if (!hasSectionFolders(courseRoot)) continue

      candidates.push({
        courseRoot,
        folderName: courseEntry.name,
        instructorName: folderEntry.name,
      })
    }
  }

  return candidates
}

function findCoverPath(courseRoot: string) {
  const cover = listVisibleEntries(courseRoot).find((entry) => {
    if (!entry.isFile()) return false
    return imageExtensions.has(path.extname(entry.name).toLowerCase())
  })

  return cover ? relativeToCoursesDir(path.join(courseRoot, cover.name)) : null
}

function getCourseByRoot(rootPath: string) {
  return getDb().prepare('SELECT * FROM courses WHERE root_path = ?').get(rootPath) as CourseRecord
}

function getSection(courseId: number, sectionIndex: number) {
  return getDb()
    .prepare('SELECT * FROM sections WHERE course_id = ? AND section_index = ?')
    .get(courseId, sectionIndex) as SectionRecord
}

function getLessonBySectionIndex(sectionId: number, lessonIndex: number) {
  return getDb()
    .prepare('SELECT * FROM lessons WHERE section_id = ? AND lesson_index = ?')
    .get(sectionId, lessonIndex) as LessonRecord | undefined
}

function getSectionByIndex(courseId: number, sectionIndex: number) {
  return getDb()
    .prepare('SELECT * FROM sections WHERE course_id = ? AND section_index = ?')
    .get(courseId, sectionIndex) as SectionRecord | undefined
}

function collectAttachmentFiles(attachmentsRoot: string) {
  const files: string[] = []

  function walk(directory: string) {
    for (const entry of listVisibleEntries(directory)) {
      const absolutePath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        walk(absolutePath)
      } else if (entry.isFile() && path.extname(entry.name).toLowerCase() !== '.md') {
        // Markdown files are lesson notes, shown on the lesson page instead.
        files.push(absolutePath)
      }
    }
  }

  if (existsSync(attachmentsRoot)) walk(attachmentsRoot)
  return files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

function attachmentIndexFor(attachmentsRoot: string, absolutePath: string) {
  const relativePath = normalizeRelativePath(path.relative(attachmentsRoot, absolutePath))
  const segments = relativePath.split('/')

  const folderMatch = segments.length > 1 ? /^(\d+)$/.exec(segments[0]) : null
  if (folderMatch) return Number(folderMatch[1])

  const fileMatch = leadingNumberPattern.exec(path.basename(absolutePath))
  return fileMatch ? Number(fileMatch[1]) : null
}

function courseAttachmentTargetFor(
  courseId: number,
  attachmentsRoot: string,
  absolutePath: string,
) {
  const relativePath = normalizeRelativePath(path.relative(attachmentsRoot, absolutePath))
  const segments = relativePath.split('/')
  const indexSource = segments.length > 1 ? segments[0] : path.basename(absolutePath)
  const match = courseAttachmentPattern.exec(indexSource)
  if (!match) return null

  const sectionIndex = Number(match[1])
  const lessonIndex = Number(match[2])
  const section = getSectionByIndex(courseId, sectionIndex)
  if (!section) return null

  return {
    section,
    lesson: getLessonBySectionIndex(section.id, lessonIndex),
    attachmentIndex: lessonIndex,
  } satisfies AttachmentTarget
}

function insertAttachment(
  courseId: number,
  target: AttachmentTarget,
  attachmentAbsolutePath: string,
) {
  const db = getDb()
  const attachmentStats = statSync(attachmentAbsolutePath)
  const attachmentRelativePath = relativeToCoursesDir(attachmentAbsolutePath)
  const attachmentName = path.basename(attachmentAbsolutePath)
  const extension = path.extname(attachmentName).replace(/^\./, '').toLowerCase() || null

  return db
    .prepare(
      `
    INSERT INTO attachments (
      course_id,
      section_id,
      lesson_id,
      attachment_index,
      name,
      relative_path,
      extension,
      size_bytes,
      mtime_ms,
      unavailable,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
    ON CONFLICT(relative_path) DO UPDATE SET
      course_id = excluded.course_id,
      section_id = excluded.section_id,
      lesson_id = excluded.lesson_id,
      attachment_index = excluded.attachment_index,
      name = excluded.name,
      extension = excluded.extension,
      size_bytes = excluded.size_bytes,
      mtime_ms = excluded.mtime_ms,
      unavailable = 0,
      updated_at = CURRENT_TIMESTAMP
  `,
    )
    .run(
      courseId,
      target.section.id,
      target.lesson?.id ?? null,
      target.attachmentIndex,
      attachmentName,
      attachmentRelativePath,
      extension,
      attachmentStats.size,
      Math.round(attachmentStats.mtimeMs),
    ).changes
}

function upsertLesson(section: SectionRecord, lessonFile: LessonFile) {
  const lessonStats = statSync(lessonFile.absolutePath)

  return getDb()
    .prepare(
      `
    INSERT INTO lessons (
      course_id,
      section_id,
      lesson_index,
      title,
      relative_path,
      size_bytes,
      mtime_ms,
      sort_order,
      unavailable,
      updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, CURRENT_TIMESTAMP)
    ON CONFLICT(section_id, lesson_index) DO UPDATE SET
      title = excluded.title,
      relative_path = excluded.relative_path,
      size_bytes = excluded.size_bytes,
      mtime_ms = excluded.mtime_ms,
      sort_order = excluded.sort_order,
      unavailable = 0,
      updated_at = CURRENT_TIMESTAMP
  `,
    )
    .run(
      section.course_id,
      section.id,
      lessonFile.lessonIndex,
      lessonFile.title,
      relativeToCoursesDir(lessonFile.absolutePath),
      lessonStats.size,
      Math.round(lessonStats.mtimeMs),
      lessonFile.lessonIndex,
    ).changes
}

export function scanCourseLibrary(): ScanSummary {
  const config = getServerConfig()
  const db = getDb()
  const scanRun = db.prepare('INSERT INTO scan_runs (status) VALUES (?)').run('running')
  const scanRunId = Number(scanRun.lastInsertRowid)
  const errors: string[] = []
  const summary: ScanSummary = {
    scanRunId,
    status: 'success',
    coursesFound: 0,
    sectionsFound: 0,
    lessonsFound: 0,
    attachmentsFound: 0,
    filesChanged: 0,
    errors,
  }

  try {
    db.exec('BEGIN')
    summary.filesChanged += db.prepare('UPDATE lessons SET unavailable = 1').run().changes
    summary.filesChanged += db.prepare('UPDATE attachments SET unavailable = 1').run().changes

    const courseCandidates = discoverCourseCandidates(config.coursesDir)
    const candidateRootPaths = courseCandidates.map((candidate) =>
      relativeToCoursesDir(candidate.courseRoot),
    )

    if (candidateRootPaths.length) {
      const placeholders = candidateRootPaths.map(() => '?').join(', ')
      summary.filesChanged += db
        .prepare(`DELETE FROM courses WHERE root_path NOT IN (${placeholders})`)
        .run(...candidateRootPaths).changes
    } else {
      summary.filesChanged += db.prepare('DELETE FROM courses').run().changes
    }

    for (const candidate of courseCandidates) {
      const { courseRoot } = candidate
      const rootPath = relativeToCoursesDir(courseRoot)
      const metadata = readMetadata(courseRoot, errors)
      const courseName =
        stringField(metadata.courseName) || stringField(metadata.title) || candidate.folderName
      const creator =
        stringField(metadata.creator) ||
        stringField(metadata.instructor) ||
        candidate.instructorName
      const tagsJson = JSON.stringify(mergedCourseTags(rootPath, tagsField(metadata.tags)))
      const coverPath = findCoverPath(courseRoot)
      const slug = uniqueSlug(slugify(courseName), rootPath)

      summary.filesChanged += db
        .prepare(
          `
        INSERT INTO courses (slug, course_name, creator, tags_json, root_path, cover_path, updated_at, last_scanned_at)
        VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(root_path) DO UPDATE SET
          slug = excluded.slug,
          course_name = excluded.course_name,
          creator = excluded.creator,
          tags_json = excluded.tags_json,
          cover_path = excluded.cover_path,
          updated_at = CURRENT_TIMESTAMP,
          last_scanned_at = CURRENT_TIMESTAMP
      `,
        )
        .run(slug, courseName, creator, tagsJson, rootPath, coverPath).changes

      const course = getCourseByRoot(rootPath)
      summary.coursesFound += 1

      for (const sectionEntry of listVisibleEntries(courseRoot)) {
        if (!sectionEntry.isDirectory() || sectionEntry.name === 'Attachments') continue

        const sectionMatch = numberedNamePattern.exec(sectionEntry.name)
        if (!sectionMatch) continue

        const sectionRoot = path.join(courseRoot, sectionEntry.name)
        const sectionIndex = Number(sectionMatch[1])
        const sectionTitle = sectionMatch[2].trim()
        const sectionRelativePath = relativeToCoursesDir(sectionRoot)

        summary.filesChanged += db
          .prepare(
            `
          INSERT INTO sections (course_id, section_index, title, relative_path, sort_order, updated_at)
          VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(course_id, section_index) DO UPDATE SET
            title = excluded.title,
            relative_path = excluded.relative_path,
            sort_order = excluded.sort_order,
            updated_at = CURRENT_TIMESTAMP
        `,
          )
          .run(course.id, sectionIndex, sectionTitle, sectionRelativePath, sectionIndex).changes

        const section = getSection(course.id, sectionIndex)
        summary.sectionsFound += 1

        const lessonPathsByIndex = new Map<number, string>()
        const addLesson = (lessonFile: LessonFile) => {
          const existingPath = lessonPathsByIndex.get(lessonFile.lessonIndex)
          if (existingPath) {
            errors.push(
              `Skipped lesson with duplicate number: ${lessonFile.absolutePath} (already used by ${existingPath})`,
            )
            return false
          }

          lessonPathsByIndex.set(lessonFile.lessonIndex, lessonFile.absolutePath)
          summary.filesChanged += upsertLesson(section, lessonFile)
          summary.lessonsFound += 1
          return true
        }

        lessonFilesIn(sectionRoot, (fileNumber) => fileNumber).forEach(addLesson)

        for (const lessonFolderEntry of listVisibleEntries(sectionRoot)) {
          if (!lessonFolderEntry.isDirectory()) continue

          const lessonFolderMatch = numberedNamePattern.exec(lessonFolderEntry.name)
          if (!lessonFolderMatch) continue

          const lessonFolder = path.join(sectionRoot, lessonFolderEntry.name)
          const folderNumber = Number(lessonFolderMatch[1])
          const lessonFiles = lessonFilesIn(
            lessonFolder,
            (fileNumber) => folderNumber * nestedLessonIndexStride + fileNumber,
          )
          if (!lessonFiles.length) continue

          const addedLessonFiles = lessonFiles.filter(addLesson)

          for (const attachmentAbsolutePath of collectAttachmentFiles(lessonFolder)) {
            if (!isLessonSidecarAttachment(attachmentAbsolutePath)) continue

            const lessonFile = lessonFileForSidecar(
              addedLessonFiles,
              lessonFolder,
              attachmentAbsolutePath,
            )

            summary.filesChanged += insertAttachment(
              course.id,
              {
                section,
                lesson: lessonFile
                  ? getLessonBySectionIndex(section.id, lessonFile.lessonIndex)
                  : undefined,
                attachmentIndex: lessonFile?.lessonIndex ?? null,
              },
              attachmentAbsolutePath,
            )

            summary.attachmentsFound += 1
          }
        }

        const attachmentsRoot = path.join(sectionRoot, 'Attachments')
        for (const attachmentAbsolutePath of collectAttachmentFiles(attachmentsRoot)) {
          const attachmentIndex = attachmentIndexFor(attachmentsRoot, attachmentAbsolutePath)
          const lesson =
            attachmentIndex === null
              ? undefined
              : getLessonBySectionIndex(section.id, attachmentIndex)

          summary.filesChanged += insertAttachment(
            course.id,
            {
              section,
              lesson,
              attachmentIndex,
            },
            attachmentAbsolutePath,
          )

          summary.attachmentsFound += 1
        }
      }

      const courseAttachmentsRoot = path.join(courseRoot, 'Attachments')
      for (const attachmentAbsolutePath of collectAttachmentFiles(courseAttachmentsRoot)) {
        const target = courseAttachmentTargetFor(
          course.id,
          courseAttachmentsRoot,
          attachmentAbsolutePath,
        )

        if (!target) {
          errors.push(`Could not match attachment to lesson: ${attachmentAbsolutePath}`)
          continue
        }

        summary.filesChanged += insertAttachment(course.id, target, attachmentAbsolutePath)
        summary.attachmentsFound += 1
      }
    }

    db.exec('COMMIT')
    db.prepare(
      `
      UPDATE scan_runs
      SET
        status = ?,
        finished_at = CURRENT_TIMESTAMP,
        courses_found = ?,
        sections_found = ?,
        lessons_found = ?,
        attachments_found = ?,
        files_changed = ?,
        error_log = ?
      WHERE id = ?
    `,
    ).run(
      'success',
      summary.coursesFound,
      summary.sectionsFound,
      summary.lessonsFound,
      summary.attachmentsFound,
      summary.filesChanged,
      errors.length ? JSON.stringify(errors) : null,
      scanRunId,
    )
  } catch (error) {
    db.exec('ROLLBACK')
    summary.status = 'failed'
    errors.push(String(error))
    db.prepare(
      `
      UPDATE scan_runs
      SET status = ?, finished_at = CURRENT_TIMESTAMP, error_log = ?
      WHERE id = ?
    `,
    ).run('failed', JSON.stringify(errors), scanRunId)
  }

  return summary
}
