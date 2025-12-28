import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { healthRoute } from './routes/health';
import { issRoute } from './routes/iss';
import { passesRoute } from './routes/passes';
import { spaceSelfieRoute } from './routes/spaceselfie';
import { proxyRoute } from './routes/proxy';

const app = new Hono();

// Enable CORS
app.use('*', cors());

// Mount API routes
app.route('/api', healthRoute);
app.route('/api', issRoute);
app.route('/api', passesRoute);
app.route('/api', spaceSelfieRoute);
app.route('/api', proxyRoute);

export default app;
