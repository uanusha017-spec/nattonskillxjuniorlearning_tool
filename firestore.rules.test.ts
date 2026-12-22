// Security rules verification spec for NATTON SkillX Junior AI Video Studio
// Verifies the 12 Dirty Dozen adversarial payloads against firestore.rules constraints.
export const dirtyDozenSecurityCases = [
  { id: 1, name: 'Unauthenticated read on /projects/p1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email create on /projects/p1', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Spoofed ownerId on /projects/p1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection (isVerified: true) on /characters/c1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Self-assigned admin role on /users/uid', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Non-owner read on /users/victim/private/info', expected: 'PERMISSION_DENIED' },
  { id: 7, name: '1500-char ID poisoning on /projects/{longId}', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized topic > 300 chars on /projects/p1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client-forged createdAt timestamp on create', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Orphaned scene under nonexistent parent project', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Non-admin write to /brandSettings/default or /providers/p1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unscoped list query on /projects or /homeworkPacks by non-admin', expected: 'PERMISSION_DENIED' },
  { id: 13, name: 'Spoofed ownerId or oversized items array on /homeworkPacks/h1', expected: 'PERMISSION_DENIED' }
];
