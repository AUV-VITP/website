/** The name on the doors, by the first part of the address. */
export const rooms: Record<string, string> = { '': 'The lab', tour: 'Quick tour', projects: 'Projects', team: 'Team', 'deep-dive': 'The Deep Dive', simulation: 'Simulation', log: 'Build log', sponsors: 'Support us' };
export const roomKey = (path: string) => path.split('/')[1] ?? '';
export const roomName = (path: string) => rooms[roomKey(path)] ?? '';

/** Rooms you can walk into on the homepage: where to stand there (in screens of scrolling) and the colour that fills the screen on the way through. */
export const doors: Record<string, { at: number; veil: string }> = { projects: { at: 3.35, veil: '#0a4080' }, team: { at: 4.05, veil: '#eef4f7' }, 'deep-dive': { at: 5.0, veil: '#fafcfb' }, simulation: { at: 12.0, veil: '#0d1a24' } };

/** The order the rooms are visited in, for the link at the end of each page. Pictures are in public/rooms. */
export const route: { key: string; line: string }[] = [
  { key: 'projects', line: 'Drawings and 3D models of the two vehicles we are working on.' },
  { key: 'team', line: 'The students behind the vehicles and what each of them looks after.' },
  { key: 'deep-dive', line: "What we've tried, what we measured and what we'd change next time." },
  { key: 'simulation', line: 'Replay a full mission, ping by ping, and see what our tests have shown.' },
];
