// Minimal stand-in for the Upscale API used by the emulator E2E run. No dependencies.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8000;
const polls = {};
const job = (id, status, progress) => ({
  id, status, job_type: 'upscale', input_filename: 'sample.jpg', input_file_type: 'image',
  output_file_path: status === 'completed' ? '/out/result.png' : null,
  progress_percentage: progress, credits_reserved: 15.5, credits_consumed: status === 'completed' ? 15.5 : 0,
  estimated_remaining_seconds: status === 'completed' ? null : 20, error_message: null,
  created_at: new Date().toISOString(), started_at: new Date().toISOString(),
  completed_at: status === 'completed' ? new Date().toISOString() : null, config: null,
});

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const send = (obj, status = 200) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(obj)); };
  console.log(req.method, p);
  req.on('data', () => {}); // drain uploads
  req.on('end', () => {
    if (p === '/health') return send({status: 'ok'});
    if (p.endsWith('/auth/login') || p.endsWith('/auth/register')) return send({access_token: 'e2e-token', token_type: 'bearer', expires_in: 3600});
    if (p.endsWith('/auth/me')) return send({id: 'u1', email: 'alex@example.com', username: 'alex', created_at: '2026-11-02T10:00:00Z'});
    if (p.endsWith('/auth/logout')) { res.writeHead(204); return res.end(); }
    if (p.endsWith('/supported-scales')) return send({supported_scales: [2, 4, 8], options: [{scale: 2, label: 'HD', resolution: '1280x720'}, {scale: 4, label: '2K', resolution: '2560x1440'}, {scale: 8, label: '4K', resolution: '3840x2160'}]});
    if (p.endsWith('/credits/estimate')) return send({estimated_credits: 15.5});
    if (p.endsWith('/credits/wallet')) return send({balance: 120});
    if (p.endsWith('/credits/transactions')) return send([{id: 't1', transaction_type: 'Welcome credits', amount: 30, created_at: '2026-11-02T10:00:00Z'}]);
    if (p === '/api/v1/jobs' && req.method === 'POST') { polls['e2e-job'] = 0; return send(job('e2e-job', 'pending', 0)); }
    if (p === '/api/v1/jobs' && req.method === 'GET') return send([job('e2e-job', 'completed', 100)]);
    if (p === '/api/v1/jobs' && req.method === 'DELETE') return send({});
    const dl = p.match(/\/jobs\/([^/]+)\/download$/);
    if (dl) { res.writeHead(200, {'content-type': 'image/png'}); return fs.createReadStream(path.join(__dirname, 'assets/enhanced.png')).pipe(res); }
    const m = p.match(/\/jobs\/([^/]+)$/);
    if (m && req.method === 'GET') {
      const n = (polls[m[1]] = (polls[m[1]] || 0) + 1);
      return send(n < 2 ? job(m[1], 'pending', 0) : n < 4 ? job(m[1], 'processing', n * 25) : job(m[1], 'completed', 100));
    }
    if (m && req.method === 'DELETE') { res.writeHead(204); return res.end(); }
    return send({detail: 'not found'}, 404);
  });
}).listen(PORT, '0.0.0.0', () => console.log('mock api on', PORT));
