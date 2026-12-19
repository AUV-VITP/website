/* Sponsors appear on /sponsors/ as soon as there is one here. Put the logo in public/sponsors/. */
export const sponsors: { name: string; logo: string; url: string }[] = [];

/** What isonavi-rov costs to build, in rupees, from the estimate in its README. */
export const costs: [string, number, string][] = [
  ['Hull and frame', 23000, 'tube, seals, end caps and the frame'],
  ['Thrusters and drives', 34000, 'six motors, their controllers, propellers and housings'],
  ['Power and tether', 18000, '50 m of tether and the 48 V supply'],
  ['Computers and network', 14000, 'the onboard computer and control board'],
  ['Camera and sensors', 13000, 'a low-light camera, lamps, depth and motion sensors'],
  ['Safety and wiring', 15500, 'kill switch, fuses, leak sensors and connectors'],
  ['Machining and printing', 9000, 'cutting, welding and printed parts'],
  ['Pool sessions and bench tests', 17500, 'four pool bookings, a thruster bench and a scale'],
  ['Foam, ballast and tether handling', 7000, 'what makes it float level'],
  ['Spare money for surprises', 14000, 'we expect a few'],
];
