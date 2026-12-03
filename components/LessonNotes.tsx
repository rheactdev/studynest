import Markdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'

type LessonNotesProps = {
  markdown: string
  // URLs of the files beside the lesson, keyed by file name, so images and links in the notes
  // that name one of those files load it.
  fileUrls: Record<string, string>
}

function fileNameKey(url: string) {
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('/') || url.startsWith('#')) return null

  try {
    return decodeURIComponent(url).split('/').pop()?.normalize('NFC') ?? null
  } catch {
    return null
  }
}

export function LessonNotes({ markdown, fileUrls }: LessonNotesProps) {
  return (
    <div className="lesson-notes mt-6">
      <Markdown
        components={{
          a: ({ href, children }) => (
            <a href={href} rel="noreferrer" target="_blank">
              {children}
            </a>
          ),
        }}
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => {
          const key = fileNameKey(url)
          return (key && fileUrls[key]) || defaultUrlTransform(url)
        }}
      >
        {markdown}
      </Markdown>
    </div>
  )
}
