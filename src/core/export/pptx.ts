import type { Run } from '../layout/lines.ts';
import type { Paragraph } from '../layout/paragraphs.ts';
import type { Story, StoryPage } from '../layout/story.ts';
import { familyOf } from './fontNames.ts';
import { OFFICE, contentTypes, esc, relations, xmlFile, type Parts, type Relation } from './xml.ts';

/** Writes each page as a slide: a picture of everything that is not text, and text boxes that the user can change. */

const MAIN = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const DRAW = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const SPACES = `xmlns:a="${DRAW}" xmlns:r="${OFFICE}" xmlns:p="${MAIN}"`;
const EMU = 12_700;
/** PowerPoint opens slides from 1 inch to 56 inches. */
const [LEAST, MOST] = [914_400, 51_206_400];

const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const fill = (color: string) => `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>`;

function theme(): string {
  const colors = { dk1: '000000', lt1: 'FFFFFF', dk2: '1E3A34', lt2: 'EEF3F1', accent1: '1E6652', accent2: '3FA37F', accent3: 'FFC21A', accent4: '4F7CAC', accent5: 'A8577E', accent6: '7A7A7A', hlink: '0563C1', folHlink: '954F72' };
  const font = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const line = `<a:ln w="6350">${fill('phClr')}</a:ln>`;
  const effect = '<a:effectStyle><a:effectLst/></a:effectStyle>';
  return xmlFile(`<a:theme xmlns:a="${DRAW}" name="Plain"><a:themeElements><a:clrScheme name="Plain">${Object.entries(colors).map(([name, value]) => `<a:${name}><a:srgbClr val="${value}"/></a:${name}>`).join('')}</a:clrScheme><a:fontScheme name="Plain"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme><a:fmtScheme name="Plain"><a:fillStyleLst>${fill('phClr').repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill('phClr').repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
}

interface Place { scale: number; dx: number; dy: number }

class SlideWriter {
  readonly links: Relation[] = [{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }];
  private shapes = '';
  private id = 1;
  private readonly place: Place;

  constructor(place: Place) {
    this.place = place;
  }

  private box(x: number, y: number, width: number, height: number): string {
    const { scale, dx, dy } = this.place;
    return `<a:xfrm><a:off x="${Math.round((x * scale + dx) * EMU)}" y="${Math.round((y * scale + dy) * EMU)}"/><a:ext cx="${Math.max(1, Math.round(width * scale * EMU))}" cy="${Math.max(1, Math.round(height * scale * EMU))}"/></a:xfrm>`;
  }

  picture(file: string, page: StoryPage): void {
    this.links.push({ id: 'rId2', type: 'image', target: `../media/${file}` });
    this.id += 1;
    this.shapes += `<p:pic><p:nvPicPr><p:cNvPr id="${this.id}" name="Page"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${this.box(0, 0, page.width, page.height)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  }

  private run({ text, style, url, raise }: Run, size: number): string {
    const family = esc(familyOf(style.font));
    let link = '';
    if (url) {
      const id = `rId${this.links.length + 10}`;
      this.links.push({ id, type: 'hyperlink', target: url, outside: true });
      link = `<a:hlinkClick r:id="${id}"/>`;
    }
    const points = Math.round((raise ? size : style.size) * this.place.scale * 100);
    return `<a:r><a:rPr lang="en-US" sz="${Math.min(400_000, Math.max(100, points))}"${style.bold ? ' b="1"' : ''}${style.italic ? ' i="1"' : ''}${raise ? ` baseline="${raise === 'up' ? 30_000 : -25_000}"` : ''} dirty="0"><a:solidFill><a:srgbClr val="${style.color.slice(1).toUpperCase()}"/></a:solidFill><a:latin typeface="${family}"/><a:ea typeface="${family}"/>${link}</a:rPr><a:t>${esc(text)}</a:t></a:r>`;
  }

  text(paragraph: Paragraph): void {
    const { x, y, right, bottom, size, step, lines, align, marker, runs } = paragraph;
    this.id += 1;
    const many = lines > 1;
    const bullet = marker && !marker.ordered;
    const indent = Math.round(1.2 * size * this.place.scale * EMU);
    const spacing = many && step ? `<a:lnSpc><a:spcPts val="${Math.round(step * this.place.scale * 100)}"/></a:lnSpc>` : '';
    const own = marker && !bullet ? [{ ...runs[0]!, text: `${marker.text} ` }, ...runs] : runs;
    const properties = `<a:pPr algn="${{ left: 'l', center: 'ctr', right: 'r' }[align]}"${bullet ? ` marL="${indent}" indent="-${indent}"` : ''}>${spacing}<a:spcBef><a:spcPts val="0"/></a:spcBef>${bullet ? `<a:buFont typeface="Arial"/><a:buChar char="${esc(marker.text)}"/>` : '<a:buNone/>'}</a:pPr>`;
    // Another font can be a little wider. Some more room keeps the same words on each line.
    const room = many ? 0.02 * (right - x) + 0.3 * size : 0;
    const left = align === 'right' ? x - room : align === 'center' ? x - room / 2 : x;
    this.shapes += `<p:sp><p:nvSpPr><p:cNvPr id="${this.id}" name="Text ${this.id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${this.box(left, y - 0.12 * size, right - x + room, bottom - y + 0.12 * size)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="${many ? 'square' : 'none'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p>${properties}${own.map((run) => this.run(run, size)).join('')}</a:p></p:txBody></p:sp>`;
  }

  xml(): string {
    return xmlFile(`<p:sld ${SPACES}><p:cSld><p:spTree>${TREE}${this.shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
  }
}

/** "pictures" has the file name for each page, or null for a page with nothing but text. */
export function pptxParts(story: Story, pictures: (string | null)[]): Parts {
  const [first] = story.pages as [StoryPage];
  const fit = Math.min(MOST / (Math.max(first.width, first.height) * EMU), Math.max(1, LEAST / (Math.min(first.width, first.height) * EMU)));
  const [width, height] = [first.width * fit, first.height * fit];
  const parts: Parts = {};
  for (const [i, page] of story.pages.entries()) {
    const scale = Math.min(width / page.width, height / page.height);
    const writer = new SlideWriter({ scale, dx: (width - page.width * scale) / 2, dy: (height - page.height * scale) / 2 });
    if (pictures[i]) writer.picture(pictures[i], page);
    for (const block of page.blocks) {
      // Text on its side stays in the picture of the page.
      if (block.kind === 'paragraph' && !block.turned) writer.text(block.paragraph);
      else if (block.kind === 'table') for (const cell of block.table.cells) for (const paragraph of cell.paragraphs) writer.text(paragraph);
    }
    parts[`ppt/slides/slide${i + 1}.xml`] = writer.xml();
    parts[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = relations(writer.links);
  }
  const slides = story.pages.map((_, i) => i + 1);
  const map = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';
  return {
    '[Content_Types].xml': contentTypes({
      'ppt/presentation.xml': 'presentationml.presentation.main', 'ppt/slideMasters/slideMaster1.xml': 'presentationml.slideMaster', 'ppt/slideLayouts/slideLayout1.xml': 'presentationml.slideLayout', 'ppt/theme/theme1.xml': 'theme',
      ...Object.fromEntries(slides.map((n) => [`ppt/slides/slide${n}.xml`, 'presentationml.slide'])),
    }),
    '_rels/.rels': relations([{ id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' }]),
    'ppt/presentation.xml': xmlFile(`<p:presentation ${SPACES}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((n) => `<p:sldId id="${255 + n}" r:id="rId${n + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${Math.round(width * EMU)}" cy="${Math.round(height * EMU)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`),
    'ppt/_rels/presentation.xml.rels': relations([{ id: 'rId1', type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' }, { id: 'rId2', type: 'theme', target: 'theme/theme1.xml' }, ...slides.map((n) => ({ id: `rId${n + 2}`, type: 'slide', target: `slides/slide${n}.xml` }))]),
    'ppt/slideMasters/slideMaster1.xml': xmlFile(`<p:sldMaster ${SPACES}><p:cSld><p:bg><p:bgPr>${fill('bg1')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMap ${map}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': relations([{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { id: 'rId2', type: 'theme', target: '../theme/theme1.xml' }]),
    'ppt/slideLayouts/slideLayout1.xml': xmlFile(`<p:sldLayout ${SPACES} type="blank"><p:cSld name="Blank"><p:spTree>${TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`),
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': relations([{ id: 'rId1', type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]),
    'ppt/theme/theme1.xml': theme(),
    ...parts,
  };
}
