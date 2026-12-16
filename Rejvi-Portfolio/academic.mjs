// Editable study plans. Keep proposed measurements separate from completed research.
export const academicDefaults = {
  manuscripts: [
    {
      id: 'mesh-hop-budget', published: true, year: '2026',
      category: 'Offline messaging', status: 'Study proposal',
      title: 'How far should a Bluetooth message travel?',
      summary: 'One phone can carry a message past the range of another. How many extra transmissions does it take to reach the last person in a group?',
      method: 'Compare a line of phones with a small group in a room, changing only the maximum number of hops in each run.',
      body: `## The last phone in the line
Imagine four phones, A through D. Each phone can reach only its immediate neighbours. A message from A takes three transmissions to reach D, even when the links work perfectly. In a room where every phone can hear A, the same forwarding rule creates extra copies with no gain in reach.
## A small, repeatable test
I would start with a fixed set of short, numbered messages and a quiet interval between sends. For each arrangement I would try budgets of one, two and three hops, counting the initial transmission as one hop. Each relay would remember the last 100 message IDs and forward a new ID only if a hop remains.
For each run I would save the send log and one receive log per device. Matching on message ID lets me count unique deliveries separately from repeat receptions. I would repeat the trial with the sender and receiver positions reversed.
## What would count as an improvement?
I would report the fraction of messages reaching D alongside total transmissions per unique delivery to D. A run with zero deliveries would be marked separately. If two budgets reach D equally often, the one that requires fewer transmissions is the better choice for this layout.
## What this misses
A moving phone changes the path while a message is travelling. A second trial would move one relay out of range and back again, then check whether an old ID reappears after the cache fills. The note outlines a test plan. It contains no measured results.`,
      url: '', pdf: ''
    },
    {
      id: 'p2p-session-lifetime', published: true, year: '2026',
      category: 'File transfer', status: 'Study proposal',
      title: 'When can the sender close the tab?',
      summary: 'In a peer-to-peer file transfer started with a QR code, one guest can finish downloading while a second is still waiting. The sender needs a clear signal for when it is safe to leave.',
      method: 'Trace each guest’s progress in a temporary sharing session and compare completion signals with the files each guest receives.',
      body: `## One file, two guests
Consider sharing a set of lecture notes after class. Two people scan the same code. The first person saves a copy and walks away. The second joins late. A single “complete” label describes the first transfer but tells the host very little about the second.
## Defining completion
I would record four events separately for each guest. The guest joins, the first bytes arrive, the last bytes arrive and the received file matches the original. A match can confirm that the bytes arrived intact. It cannot tell the host whether the recipient saved the file to disk.
## A controlled interruption
I would use a test file with a known digest and two receiving devices. In one trial both guests join together. In the next, one joins after the first transfer has begun. For each arrangement I would close the host tab at three points, then repeat the transfer with the host left open as a baseline.
- Just after the second guest joins
- When the first guest confirms a match
- When both guests confirm a match
## The interface question
For each trial I would compare the last status visible to the sender with the number of matching files on the receiving devices. The most useful error to count is a false all-clear. If that happens, I would try showing a separate receipt for each guest and an explicit warning when a transfer is pending.
This proposal covers guests already in the session. A sender still has to decide when to stop accepting new guests. The next step is to run the trials.`,
      url: '', pdf: ''
    }
  ],
  roadmap: [
    {
      id: 'trace-a-message', title: 'Trace a message from phone to phone',
      stage: 'Planned', period: '', published: true,
      description: 'Map a short Bluetooth route and compare the number of relays with the number of messages delivered.', url: ''
    },
    {
      id: 'file-transfer-feedback', title: 'Make the end of a file transfer clearer',
      stage: 'Planned', period: '', published: true,
      description: 'Try a separate progress indicator for each guest and check what happens when the host leaves early.', url: ''
    },
    {
      id: 'publish-trials', title: 'Write up the trials',
      stage: 'Proposed', period: '', published: true,
      description: 'Pair each observation with a test setup, a small table of results and the limits of the experiment.', url: ''
    }
  ]
};
