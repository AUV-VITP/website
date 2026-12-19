/* The build log, newest first. Each entry is a day or two of work taken from the commit history of the two vehicle repositories.
   Add new ones at the top: date, a short title, what was done, which vehicle and, if there is one, a picture from public/. */
export interface Entry { date: string; title: string; text: string; what: 'isonavi-1' | 'isonavi-rov'; image?: string; alt?: string }
export const log: Entry[] = [
  { date: '2026-11-10', title: 'The ROV moves to six thrusters', text: "The team's SolidWorks design went into the repository, along with a new power study. The documents now describe the six-thruster build.", what: 'isonavi-rov', image: '/assets/side-rov.webp', alt: 'isonavi-rov seen from the side' },
  { date: '2026-11-09', title: 'Piloting it from a keyboard', text: 'We added keyboard control and a ground station to the simulator, and some rivers to drive in with a realistic flood current.', what: 'isonavi-rov' },
  { date: '2026-10-25', title: 'A pool to practise in', text: 'The ROV and its practice pool now run in the Gazebo simulator. We checked the model against our own calculations.', what: 'isonavi-rov' },
  { date: '2026-10-24', title: 'Moving the tow point', text: 'The tether now pulls from the height of the centre of gravity. We also added a little buoyancy and changed the supply voltage.', what: 'isonavi-rov' },
  { date: '2026-10-23', title: 'Starting on a vehicle for the pool', text: 'We sized isonavi-rov, built a simulated course for it and let the pilot and the camera share control.', what: 'isonavi-rov' },
  { date: '2026-08-24', title: 'Counting the cost', text: 'The weight and the budget both add up now, with every price in rupees.', what: 'isonavi-1' },
  { date: '2026-08-23', title: 'What if a thruster fails?', text: 'We worked out what losing one thruster would do and what it would cost to fix, then added the energy budget and a full list of parts.', what: 'isonavi-1' },
  { date: '2026-08-22', title: 'Finding a mistake in the CAD', text: 'Modelling every component showed that the vehicle is less stable than our simulator had assumed. We corrected the number, sized the pressure hull and worked out the drag part by part.', what: 'isonavi-1', image: '/assets/front-drag.webp', alt: 'isonavi-1 seen from the front' },
  { date: '2026-08-21', title: 'Running on the real flight computer', text: 'The software ran on the small board that will go inside the vehicle, connected to a simulated river.', what: 'isonavi-1' },
  { date: '2026-08-20', title: 'Five missions, five finishes', text: 'We flew the same mission five times with different sensor noise. This is also when the sonar detector results came in.', what: 'isonavi-1', image: '/assets/sonar-wide.webp', alt: 'A simulated sonar image of a riverbed' },
  { date: '2026-08-19', title: 'First commit', text: 'A sonar simulator, a model of how the vehicle moves, and one complete mission without a pilot.', what: 'isonavi-1' },
];

/** From the development plan in the isonavi-rov README. Days are counted from the day the build starts. */
export const plan: [string, string, string][] = [
  ['1 to 18', 'Design', 'Fix the size, weight and voltage, then finish the CAD and the wiring plan.'],
  ['19 to 38', 'Parts', 'Cut the frame, build the thrusters and measure their thrust on a bench.'],
  ['39 to 46', 'Sealing', 'Seal the hull and dunk it before any electronics go in.'],
  ['47 to 60', 'Assembly', 'Put everything on the frame and trim it until it floats level.'],
  ['61 to 75', 'Pool', 'Drive through gates, run a practice course, then fix what went wrong.'],
];

/** Student competitions for vehicles like ours. status: what the team has decided, for example 'We have entered'. Left empty, nothing is claimed. Checked on 19 December 2026. */
export const events: { name: string; place: string; start?: string; end?: string; when: string; text: string; link: string; status: string }[] = [
  { name: 'Singapore AUV Challenge', place: 'Singapore Polytechnic', start: '2027-02-24', end: '2027-02-27', when: '24 to 27 February 2027', text: 'Autonomous vehicles only, in a pool. Teams can have up to 11 people.', link: 'https://sauvc.org/', status: '' },
  { name: 'RoboSub', place: 'Run by RoboNation, United States', start: '2027-08-10', end: '2027-08-15', when: '10 to 15 August 2027', text: "Autonomous vehicles only. 2027 is the competition's 30th anniversary.", link: 'https://robosub.org/', status: '' },
  { name: 'National Student Challenge Programme', place: 'NIOT, India', when: '2027 dates not announced yet', text: 'Previously called SAVe. For the 2026 edition, student presentations were planned for September.', link: 'https://www.niot.res.in/scp/', status: '' },
];
