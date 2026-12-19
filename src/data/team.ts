/* The team, in display order.
   photo: put a 4:5 image in public/team/ and set e.g. '/team/aadi.jpg'. The scan then reveals the photo.
   Until there is one, the scan shows a plain model instead.
   Leave role or work empty and that line is simply not shown. */
export interface Member { name: string; role: string; work?: string; photo?: string; github?: string; linkedin?: string }

export const team: Member[] = [
  // Roles and work below are taken from the isonavi-rov README.
  { name: 'Aadi Joshi', role: 'Software and controls lead', work: 'ROS 2 stack, thrust allocation, shared control and the simulator', github: 'aadi-joshi' },
  { name: 'Chaitanya Karole', role: 'Mechanical lead', work: 'Frame, acrylic hull and thruster mounts, from CAD to sealing and dunk tests' },
  { name: 'Rohit Wakade', role: 'Electrical and power lead', work: 'Power path, fusing, thruster wiring, kill switch and leak detection' },
  { name: 'Hasan Rupawalla', role: 'Research and vision lead', work: 'Camera and lighting, target detection, test plans and pool data', github: 'hasanr-26' },
  // Members of the GitHub organisation whose roles still need filling in.
  { name: 'Kavya Bhand', role: '', github: 'kavyabhand' },
  { name: 'Manav Sharma', role: '', github: 'ManavSharma2707' },
];
