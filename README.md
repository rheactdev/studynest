# Course Player

A local-first course video player built with Next.js, SQLite, and a bold, compact UI courtesy of [Boldkit](https://github.com/ANIBIT14/boldkit). It scans a folder of downloaded courses, indexes sections, lessons, captions, attachments, and watch progress, then serves everything through stable ID-based routes.

## Screenshots

<img width="2858" height="1496" alt="2026-05-29 18 39 50 localhost 5293ca5b2fa0" src="https://github.com/user-attachments/assets/056d3868-8e56-4c97-9af0-78e7a7e740e6" />
<img width="2858" height="1496" alt="2026-05-29 18 39 37 localhost e3adcaed4daa" src="https://github.com/user-attachments/assets/d2a5d05b-e38d-4690-9b02-edcdfcd3dba9" />

## Features

- Local course library scanning into SQLite
- Section and lesson navigation
- HTML video playback with range requests
- Resume position and completion tracking
- Completed lessons shown with a success background and checkmark
- Matching `.vtt` subtitle support, including language sidecars like `intro.en.vtt`
- Lesson attachments matched from section folders or course-level attachment folders
- Course covers and metadata support

## Getting Started

Install dependencies:

```sh
pnpm install
```

Start the development server:

```sh
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment

The app reads courses and stores its database using these environment variables:

```sh
COURSES_DIR=./courses
DATA_DIR=./data
DATABASE_PATH=./data/course-player.sqlite
```

Defaults are shown above. You can put these in `.env.local`.

## Course Folder Shape

Courses go in an instructor folder, or directly in the courses folder:

```txt
courses/
  Instructor Name/
    Course Folder Name/
      cover.jpg
      00. Introduction/
        01. Welcome.mp4
        01. Welcome.en.vtt
      01. The Basics/
        01. Tutorial One.mp4
        02. Tutorial Two.mp4
      Attachments/
        01-01brush.abr
        01-01colorswatch.aco
        02-01character.psd
  Another Course Folder Name/
    00. Introduction/
      01. Welcome.mp4
```

A folder directly in the courses folder is read as a course when it has a numbered section with lessons in it, and as an instructor folder otherwise. The instructor folder's name is shown as the course's creator. A course outside an instructor folder has no creator unless its `metadata.json` names one.

### Course metadata

An optional `metadata.json` in a course folder overrides what the folder names say:

```json
{
  "courseName": "Painting Basics",
  "creator": "Instructor Name",
  "tags": ["Painting"]
}
```

A folder directly in the courses folder that has a `metadata.json` is always read as a course. A `metadata.json` also matters when an instructor's course folders are numbered, like `Instructor Name/01 Course Name/`. From the layout alone, the scanner reads that instructor folder as one course, with each numbered course as a section. A `metadata.json` in one of the course folders makes it read as an instructor folder.

Section folders use a numeric prefix:

```txt
00. Introduction
01. The Basics
```

Lesson videos use a numeric prefix and one of these extensions:

```txt
01. Lesson Title.mp4
02. Lesson Title.mkv
03. Lesson Title.webm
```

Supported video extensions are `mp4`, `mkv`, `webm`, `mov`, and `m4v`.

The number can be followed by `.`, a space, `-` or `_`, so `01. Title`, `01 Title` and `01 - Title` all work.

### Lesson folders

A section can also hold numbered lesson folders, one level deep. Each video inside becomes a lesson in that section, and the other files beside it become its attachments:

```txt
Instructor Name/
  Course Folder Name/
    01 Learn the features/
      01 Installation and basic settings/
        03 - Installation and basic settings.mp4
      02 Key tools and shortcuts/
        04 - Key tools and shortcuts.mp4
        04 - Key tools and shortcuts.en.vtt
        04 - Key tools and shortcuts - notes.md
        04 - Key tools and shortcuts - brush.zip
```

Lessons are ordered by folder number, then file number. If a lesson folder holds more than one video, each attachment goes to the video with the same leading number.

## Captions

Captions are matched beside the lesson video by filename:

```txt
01. Welcome.mp4
01. Welcome.vtt
01. Welcome.en.vtt
```

If multiple sidecar `.vtt` files exist, English sidecars such as `.en.vtt` are preferred.

## Lesson Notes

A Markdown file beside a lesson video is shown under the lesson title:

```txt
01 - Welcome.mp4
01 - Welcome - notes.md
```

When a folder holds several videos, a `.md` file belongs to the video whose name it starts with. Images and links in the notes that name a file in the lesson's folder load that file. `.md` files are never listed as attachments.

## Attachments

Course-level attachments use a `section-lesson` prefix. For example:

```txt
Attachments/
  1-1brush.abr
```

This attaches to section `01`, lesson `01`.

The scanner also supports section-local attachments:

```txt
01. The Basics/
  Attachments/
    01. Brush.abr
    01/
      Extra File.zip
```

## Scanning

Start the app, then scan the course library:

```sh
curl -X POST http://localhost:3000/api/scan
```

After scanning, visit `/courses` and open a course.

## Progress Tracking

Progress is stored in SQLite. The browser sends the current playback position and duration to the server:

- every few seconds during playback
- on pause
- after seeking
- when the tab is hidden
- when the page exits
- when the video ends

Lessons are marked complete when playback reaches 90% or the video ends.

## Stats

The Stats page (`/stats`) shows:

- Watch time for today, the last 7 days and all time
- Your daily streak, counting days with at least a minute of watching
- A chart of daily watch time by course, and an activity heatmap
- Lessons completed per week
- Watch time and completion for each course

Watch time is the time a lesson is actually playing. Paused, buffering and seeking time don't count, and playback speed doesn't change it. The player sends it with its regular progress updates, and SQLite stores it per day and lesson in the `watch_time` table. Days follow your browser's time zone, even when the server runs in UTC.

Watch time started being recorded with this feature, so earlier viewing isn't in the charts. Completed lessons come from existing progress, so they show up right away.

## Tags

Course tags are editable from the course detail page. Existing tags can be selected, and new tags can be created directly in the UI. Tags are stored in SQLite in `courses.tags_json`, and the scanner preserves existing user-created tags when a course is rescanned.

When deploying with Docker or Coolify, persist `/app/data` as a volume. Progress and course tags are both stored in the SQLite database there, so they survive container recreation.

## Themes

Pick the app's color theme under Admin → Theme. The choice is saved in SQLite and applies to every page.

To add a [BoldKit theme](https://boldkit.dev/themes):

1. In `app/globals.css`, copy the theme's `:root` variables into a `[data-theme='name']` block, and its `.dark` variables into a `.dark[data-theme='name'], .dark [data-theme='name']` block. See the Forest theme there.
2. Add `{ id: 'name', name: 'Display Name' }` to `themes` in `lib/themes.ts`.

The same tab picks the header logo. The logos are [Icons8](https://icons8.com) images in `public/logos/`, listed in `lib/logos.ts`.

## Scripts

```sh
pnpm dev      # Start development server
pnpm build    # Build production app
pnpm start    # Start production server
pnpm lint     # Run ESLint
```

## Tech Stack

- Next.js 16
- React 19
- SQLite via `node:sqlite`
- Tailwind CSS
- Radix UI primitives
- Lucide icons
- BoldKit-inspired UI styling

## Special Thanks

Special thanks to the BoldKit creator for making a beautiful UI and for being very helpful with issues.
