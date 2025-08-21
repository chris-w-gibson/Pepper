const http = require('http');
const fs = require('fs');
const path = require('path');

const server = http.createServer((req, res) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
  } else {
    // Serve the interactive app
    const indexPath = path.join(__dirname, 'public', 'index.html');
    
    // Check if the file exists
    if (fs.existsSync(indexPath)) {
      const html = fs.readFileSync(indexPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
    } else {
      // Fallback to simple HTML
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`
        <html>
          <head>
            <title>Pepper Dating App</title>
            <style>
              body {
                font-family: Arial, sans-serif;
                display: flex;
                justify-content: center;
                align-items: center;
                height: 100vh;
                margin: 0;
                background: linear-gradient(135deg, #ff6b6b 0%, #ff8e53 100%);
                color: white;
              }
              .container {
                text-align: center;
                padding: 2rem;
                background: rgba(0,0,0,0.1);
                border-radius: 20px;
              }
              h1 { font-size: 3rem; margin: 0; }
              .emoji { font-size: 5rem; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="emoji">🌶️</div>
              <h1>Pepper</h1>
              <p>Interactive Dating Platform</p>
              <p>Server running on port 3000</p>
            </div>
          </body>
        </html>
      `);
    }
  }
});

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // Bind to all interfaces
server.listen(PORT, HOST, () => {
  console.log(`🌶️  Pepper demo server running on http://${HOST}:${PORT} (accessible at http://localhost:${PORT})`);
});