export const studioData = {
  rehearsal: {
    name: 'Band practice spaces',
    description: 'A private, punchy-sounding room where your group can tighten the set, test new ideas and play at the volume the music deserves.',
    kit: ['Stage-ready drum setup', 'Dedicated guitar and bass rigs', 'Vocal system with multiple microphones'],
    durations: [1, 2, 3, 4],
    rooms: [
      { name: 'The Engine Room', description: 'Best for trios and compact bands', rate: 18 },
      { name: 'Rehearsal', storageName: 'The Assembly Room', description: 'Extra floor space for larger line-ups', rate: 18 }
    ]
  },
  recording: {
    name: 'Recording suites',
    description: 'Choose audio only or audio and video. Both options have a two-hour minimum.',
    kit: ['Detailed studio condenser microphone', 'Low-latency interface and reference speakers', 'Separate acoustically treated vocal area'],
    durations: [2, 3, 4],
    rooms: [
      { name: 'The Vocal Suite', rate: 23, session: 'Audio only' },
      { name: 'The Live Suite', rate: 30, session: 'Audio and video' }
    ]
  },
  podcast: {
    name: 'Conversation suites',
    description: 'Record two podcast episodes in one three-hour session. The minimum booking is two episodes.',
    kit: ['Four close-talk broadcast microphones', 'Individual monitoring for every speaker', 'Optional dual-camera recording layout'],
    durations: [3],
    rooms: [
      { name: 'The Roundtable', description: 'A comfortable setup for four voices', packagePrice: 200, session: '2 episodes · 3 hours' },
      { name: 'The Broadcast Suite', description: 'More space for guests and video', packagePrice: 200, session: '2 episodes · 3 hours' }
    ]
  }
}

export function sessionPrice(room, hours) {
  return room.packagePrice ?? room.rate * hours
}
