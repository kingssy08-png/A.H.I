import type { CinemaProject } from '../types/cinemaStudio';

export interface ZipFileEntry {
  name: string;
  data: Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pure TypeScript zero-dependency ZIP (Store method 0) archive builder.
 * Produces standard .zip files compatible with macOS, Windows, Android, and Linux.
 */
export function createZipBlob(entries: ZipFileEntry[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const fileNameBytes = encoder.encode(entry.name.replace(/^\/+/, ''));
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + fileNameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, fileNameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(fileNameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + fileNameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, fileNameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(fileNameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => new Uint8Array(u)),
    ...centralParts.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export async function sourceUrlToBytes(
  url: string
): Promise<{ bytes: Uint8Array; ext: string } | null> {
  try {
    if (!url) return null;
    if (url.startsWith('data:')) {
      const commaIdx = url.indexOf(',');
      if (commaIdx === -1) return null;
      const meta = url.slice(5, commaIdx);
      const b64 = url.slice(commaIdx + 1);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const ext = meta.includes('jpeg') || meta.includes('jpg')
        ? 'jpg'
        : meta.includes('webp')
        ? 'webp'
        : meta.includes('wav')
        ? 'wav'
        : meta.includes('mp4')
        ? 'mp4'
        : meta.includes('webm')
        ? 'webm'
        : 'png';
      return { bytes, ext };
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    const buf = new Uint8Array(await res.arrayBuffer());
    const ext = contentType.includes('jpeg')
      ? 'jpg'
      : contentType.includes('webp')
      ? 'webp'
      : contentType.includes('mp4')
      ? 'mp4'
      : contentType.includes('webm')
      ? 'webm'
      : contentType.includes('wav')
      ? 'wav'
      : 'png';
    return { bytes: buf, ext };
  } catch {
    return null;
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildProductionBibleMarkdown(project: CinemaProject): string {
  const lines: string[] = [
    `# ${project.title || 'Untitled Cinema Production'} — Production Bible`,
    ``,
    `- **Studio:** A.H.I — AI Cinema & Animation Studio`,
    `- **Visual Style:** ${project.visualStyle}`,
    `- **Aspect Ratio:** ${project.aspectRatio}`,
    `- **Scenes:** ${project.scenes.length}`,
    `- **Updated:** ${new Date(project.updatedAt).toLocaleString()}`,
    ``,
    `## Logline & Story Concept`,
    project.logline ? `> ${project.logline}\n` : '',
    project.storyConcept,
    ``,
    `## World Bible (${project.worldBible.worldName || 'Story Setting'})`,
    `- **Setting:** ${project.worldBible.settingDescription}`,
    `- **Time & Atmosphere:** ${project.worldBible.timeAndAtmosphere}`,
    `- **Color Palette:** ${project.worldBible.colorPalette.join(', ')}`,
    `- **Consistency Rules:** ${project.worldBible.consistencyRules}`,
    ``,
    `## Character Bible (${project.characters.length} Cast Members)`,
  ];

  for (const c of project.characters) {
    lines.push(
      `### ${c.name} (${c.role})`,
      `- **Face:** ${c.face}`,
      `- **Hair:** ${c.hair}`,
      `- **Outfit:** ${c.outfit}`,
      `- **Colors:** ${c.colors}`,
      `- **Voice Tone:** ${c.voiceTone}`,
      ``
    );
  }

  lines.push(`## Scene-by-Scene Storyboard & Prompts`);
  for (const s of project.scenes) {
    lines.push(
      `### Scene ${String(s.sceneNumber).padStart(2, '0')} — ${s.title} (${s.durationSeconds}s)`,
      `- **Camera Angle & Movement:** ${s.cameraAngleMovement}`,
      `- **Lighting Mood:** ${s.lightingMood}`,
      `- **Voice & Mood Direction:** ${s.voiceDirectionPrompt || s.voiceTone}`,
      `- **Dialogue / Narration:** ${s.dialogue || 'None'}`,
      `- **SFX Cue:** ${s.sfxCue || 'None'}`,
      `- **Image Prompt:** \`${s.imagePrompt}\``,
      ``
    );
  }

  return lines.filter((l) => l !== undefined).join('\n');
}

export function buildProductionBibleHtml(project: CinemaProject): string {
  const charCards = project.characters
    .map(
      (c) => `
      <div class="card">
        <div class="card-head">
          ${
            c.referenceImageUrl
              ? `<img src="${escapeHtml(c.referenceImageUrl)}" alt="${escapeHtml(c.name)}" class="avatar" />`
              : `<div class="avatar placeholder">${escapeHtml((c.name[0] || 'C').toUpperCase())}</div>`
          }
          <div>
            <h3>${escapeHtml(c.name)}</h3>
            <div class="meta">${escapeHtml(c.role)} · Voice: ${escapeHtml(c.voiceTone)}</div>
          </div>
        </div>
        <dl>
          <dt>Face</dt><dd>${escapeHtml(c.face)}</dd>
          <dt>Hair</dt><dd>${escapeHtml(c.hair)}</dd>
          <dt>Outfit</dt><dd>${escapeHtml(c.outfit)}</dd>
          <dt>Colors</dt><dd>${escapeHtml(c.colors)}</dd>
        </dl>
      </div>`
    )
    .join('');

  const sceneRows = project.scenes
    .map(
      (s) => `
      <div class="scene">
        <div class="scene-media">
          ${
            s.frameImageUrl
              ? `<img src="${escapeHtml(s.frameImageUrl)}" alt="Scene ${s.sceneNumber}" />`
              : `<div class="frame-empty">Scene ${String(s.sceneNumber).padStart(2, '0')} · Frame not rendered yet</div>`
          }
        </div>
        <div class="scene-body">
          <div class="meta">Scene ${String(s.sceneNumber).padStart(2, '0')} · ${s.durationSeconds}s · ${escapeHtml(s.cameraAngleMovement)} · ${escapeHtml(s.lightingMood)}</div>
          <h3>${escapeHtml(s.title)}</h3>
          <p><strong>Voice &amp; Mood Direction:</strong> ${escapeHtml(s.voiceDirectionPrompt || s.voiceTone)}</p>
          <p><strong>Dialogue:</strong> ${escapeHtml(s.dialogue || '—')}</p>
          <p><strong>SFX Cue:</strong> ${escapeHtml(s.sfxCue || '—')}</p>
          <p class="prompt"><strong>Image Prompt:</strong> ${escapeHtml(s.imagePrompt)}</p>
        </div>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(project.title || 'Production Bible')} — A.H.I Production Bible</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 36px; background: #ffffff; line-height: 1.5; }
  h1, h2, h3 { margin: 0 0 8px; }
  .header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }
  .meta { font-size: 12px; color: #475569; margin-bottom: 8px; }
  .section { margin-bottom: 28px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; break-inside: avoid; }
  .card-head { display: flex; gap: 12px; align-items: center; margin-bottom: 10px; }
  .avatar { width: 52px; height: 52px; border-radius: 8px; object-fit: cover; border: 1px solid #cbd5e1; }
  .avatar.placeholder { display: flex; align-items: center; justify-content: center; background: #e2e8f0; font-weight: 700; }
  dl { display: grid; grid-template-columns: 72px 1fr; gap: 4px 10px; font-size: 13px; margin: 0; }
  dt { font-weight: 600; color: #334155; }
  dd { margin: 0; }
  .scene { display: grid; grid-template-columns: 280px 1fr; gap: 18px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 14px; break-inside: avoid; }
  .scene-media img { width: 100%; border-radius: 8px; object-fit: cover; display: block; }
  .frame-empty { height: 158px; border-radius: 8px; background: #f1f5f9; display: flex; align-items: center; justify-content: center; font-size: 12px; color: #64748b; }
  .prompt { font-size: 12px; color: #334155; background: #f8fafc; padding: 8px 10px; border-radius: 6px; }
  .swatches { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
  .swatch { font-size: 11px; padding: 2px 8px; border: 1px solid #cbd5e1; border-radius: 4px; }
  @media print { body { padding: 16px; } .scene { grid-template-columns: 220px 1fr; } }
</style>
</head>
<body>
  <div class="header">
    <div class="meta">A.H.I — AI Cinema &amp; Animation Studio · Production Bible</div>
    <h1>${escapeHtml(project.title || 'Untitled Production')}</h1>
    <div class="meta">${escapeHtml(project.visualStyle)} · ${escapeHtml(project.aspectRatio)} · ${project.scenes.length} Scenes</div>
    ${project.logline ? `<p>${escapeHtml(project.logline)}</p>` : ''}
  </div>

  <div class="section">
    <h2>World Bible — ${escapeHtml(project.worldBible.worldName || 'Story Setting')}</h2>
    <p>${escapeHtml(project.worldBible.settingDescription)}</p>
    <p class="meta">Atmosphere: ${escapeHtml(project.worldBible.timeAndAtmosphere)} · Consistency: ${escapeHtml(project.worldBible.consistencyRules)}</p>
    <div class="swatches">
      ${project.worldBible.colorPalette
        .map((c) => `<span class="swatch" style="border-left: 10px solid ${escapeHtml(c)}">${escapeHtml(c)}</span>`)
        .join('')}
    </div>
  </div>

  <div class="section">
    <h2>Character Bible</h2>
    <div class="grid">${charCards}</div>
  </div>

  <div class="section">
    <h2>Storyboard &amp; Production Script</h2>
    ${sceneRows}
  </div>
</body>
</html>`;
}
