import { json } from '../lib/env';

export const onRequest = () => json({ status: 'ok', timestamp: new Date().toISOString() });
