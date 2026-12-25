import { STAGES, type Candidate, type Stage } from './types';

export async function exportCandidates(candidates: Candidate[], stages: Record<string, Stage>, shortlist: ReadonlySet<string>) {
  const [{ default: JsPdf }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new JsPdf();
  doc.setFontSize(16);
  doc.setTextColor(19, 38, 75);
  doc.text('CampusSync candidates', 14, 20);
  doc.setFontSize(10);
  doc.setTextColor(74, 90, 120);
  doc.text(`Exported ${new Date().toLocaleDateString()}, ${candidates.length} in this list`, 14, 27);
  autoTable(doc, {
    startY: 33,
    head: [['Name', 'University', 'Major', 'Graduation', 'Verified certificates', 'Stage', 'Shortlist']],
    body: candidates.map((c) => [
      c.name,
      c.university ?? '-',
      c.major ?? '-',
      c.graduation_year?.toString() ?? '-',
      String(c.verified_count),
      stages[c.id] ? STAGES[stages[c.id]] : '-',
      shortlist.has(c.id) ? 'Yes' : '-',
    ]),
    theme: 'striped',
    headStyles: { fillColor: [19, 38, 75] },
    styles: { fontSize: 9, cellPadding: 3 },
  });
  doc.save(`candidates_${new Date().toISOString().split('T')[0]}.pdf`);
}
