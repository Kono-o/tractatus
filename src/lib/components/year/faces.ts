import type { ThinkerId } from '$lib/year';

const FACES = import.meta.glob<string>('../../thinkers/*.jpg', { query: '?url', import: 'default', eager: true });
export const faceOf = (id: ThinkerId) => FACES[`../../thinkers/${id}.jpg`];
