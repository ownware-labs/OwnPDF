import type { ProblemCode, StepPlace } from '../core/errors.ts';
import type { Category } from '../core/tool.ts';

/** Every text of the shell. Each tool brings its own words in its folder. */
export interface Words {
  langName: string;
  find: string; offline: string; language: string; useLight: string; useDark: string; home: string;
  headline: string; introDrop: string; intro: string; chooseFiles: string; dropHere: string; noTool: string;
  legendPage: string; legendResult: string; legendAction: string;
  toolsForFile: string; otherFile: string; opening: string;
  files: string; pages: string; addFiles: string; replaceFile: string; sort: string; view: string;
  countFiles: (n: number) => string; countPages: (n: number) => string; needAttention: (n: number) => string;
  /** Joins facts in one line: "3 files, 12 pages". */
  comma: string;
  scale: (cm: number) => string;
  moveEarlier: string; moveLater: string; turnLeft: string; turnRight: string; remove: string; copy: string;
  pickAll: string; pickNone: string; picked: (n: number) => string; pageNumber: (n: number) => string; cutAfter: (n: number) => string; undoPages: string;
  settings: string; fileName: string; whichPages: string; pagesHint: string;
  working: string; cancel: string; ready: (n: number) => string;
  download: string; downloadAll: string; downloadOne: (name: string) => string; preparingZip: string;
  size: string; smaller: (now: string, before: string, percent: number) => string; check: string; checkOk: string; continueWith: string; startAgain: string; changeSettings: string; moreFiles: (n: number) => string;
  password: string; ownerPassword: string; openFile: string; oneFileOnly: string; twoFilesOnly: string; forFile: string; nextPeople: string;
  category: Record<Category, string>;
  problem: Record<ProblemCode, { title: string; help: string }>;
  archiveSkipped: string;
  /** The screen in front of the tools that need LibreOffice. */
  office: {
    lead: string; help: string; load: (size: string) => string; loading: string; failed: string; restartLead: string; restartHelp: string; restart: string;
    blockedLead: string; blockedHelp: string; missingLead: string; missingHelp: string;
  };
  camera: { open: string; title: string; starting: string; tip: string; taken: (n: number) => string; saving: string; which: string; shoot: string; done: string; close: string; page: (n: number) => string };
  /** Says where a workflow is. */
  stepOf: (step: StepPlace) => string;
  share: string; saving: string; saved: (name: string) => string; saveFailed: string; arriving: string; unread: (names: string) => string;
  updateReady: string; reload: string; errorTitle: string; errorHelp: string;
}
