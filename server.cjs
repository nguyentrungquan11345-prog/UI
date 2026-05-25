/**
 * ==========================================================================
 * SERVER.JS - NATIVE NODE.JS WEB SERVER & IoT CONTROLLER (ZERO-DEPENDENCY)
 * ==========================================================================
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = 8080;
const DATA_DIR = path.join(__dirname, 'data');

// Ensure database directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

// Helper: Read JSON database
function readJsonDb(filename, defaultVal = []) {
    const filePath = path.join(DATA_DIR, filename);
    if (!fs.existsSync(filePath)) {
        fs.writeFileSync(filePath, JSON.stringify(defaultVal, null, 2));
        return defaultVal;
    }
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (e) {
        console.error(`Error reading database file ${filename}:`, e);
        return defaultVal;
    }
}

// Helper: Write JSON database
function writeJsonDb(filename, data) {
    const filePath = path.join(DATA_DIR, filename);
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error(`Error writing database file ${filename}:`, e);
    }
}

// Helper: Log message directly on server state
function addServerLog(type, msg) {
    const logs = readJsonDb('logs.json', []);
    const time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    logs.unshift({ type, msg, time });
    if (logs.length > 50) logs.pop();
    writeJsonDb('logs.json', logs);
}

// ==========================================================================
// CENTRAL STATE (MANAGED BY THE NODE BACKEND SERVER)
// ==========================================================================
const ServerState = {
    sensors: {
        soilMoisture: 2450,
        temperature: 28.5,
        airHumidity: 62,
        light: 850
    },
    thresholds: {
        dry: 1200,
        wet: 3800
    },
    autoWater: true,
    valveActive: false,
    valveZones: {
        A: false,
        B: false,
        C: false
    },
    fluctuate: true
};

// Seed initial thresholds & autowater config if present
addServerLog('success', 'Node.js server system started successfully.');

// ==========================================================================
// SERVER SIDE IoT SENSOR ENGINE & SCHEDULE COMPILER LOOP
// ==========================================================================
function iotSensorLoop() {
    const state = ServerState;

    if (state.fluctuate) {
        // Natural fluctuations
        state.sensors.temperature += (Math.random() - 0.5) * 0.25;
        state.sensors.temperature = Math.max(15, Math.min(45, state.sensors.temperature));

        state.sensors.airHumidity += Math.round((Math.random() - 0.5) * 2);
        state.sensors.airHumidity = Math.max(30, Math.min(95, state.sensors.airHumidity));

        state.sensors.light += Math.round((Math.random() - 0.5) * 35);
        state.sensors.light = Math.max(0, Math.min(2500, state.sensors.light));

        // Moisture logic
        if (state.valveActive) {
            state.sensors.soilMoisture += 175;
            state.sensors.soilMoisture = Math.min(4095, state.sensors.soilMoisture);
        } else {
            const dryingFactor = state.sensors.temperature > 35 ? 30 : 15;
            state.sensors.soilMoisture -= dryingFactor;
            state.sensors.soilMoisture = Math.max(200, state.sensors.soilMoisture);
        }
    }

    // Business Rules
    const soil = state.sensors.soilMoisture;
    if (soil < state.thresholds.dry) {
        if (state.autoWater && !state.valveActive) {
            state.valveActive = true;
            state.valveZones.A = true;
            state.valveZones.B = true;
            state.valveZones.C = true;
            addServerLog('warning', `AUTO-WATERING: Dry soil (${soil} < ${state.thresholds.dry}). Emergency pump activated.`);
        }
    }

    if (soil > state.thresholds.wet) {
        if (state.valveActive || state.valveZones.A || state.valveZones.B || state.valveZones.C) {
            state.valveActive = false;
            state.valveZones.A = false;
            state.valveZones.B = false;
            state.valveZones.C = false;
            addServerLog('danger', `EMERGENCY ALERT: Soil flooded (${soil} > ${state.thresholds.wet}). Pump deactivated automatically.`);
        }
    }
}
setInterval(iotSensorLoop, 1500);

// ==========================================================================
// SERVER SIDE SCHEDULE RUNNER
// ==========================================================================
function iotScheduleLoop() {
    const state = ServerState;
    if (!state.autoWater) return; // Skip if in manual mode

    const now = new Date();
    const currentHourMin = now.toTimeString().substring(0, 5); // "06:30"
    const currentDay = now.getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat

    const schedules = readJsonDb('schedules.json', []);

    schedules.forEach(sched => {
        // Check if day matches
        if (!sched.days.includes(currentDay)) return;

        // Check if start time matches
        if (sched.time === currentHourMin) {
            // Determine active zone
            if (!state.valveActive) {
                state.valveActive = true;
                if (sched.zone === 'ALL') {
                    state.valveZones.A = true;
                    state.valveZones.B = true;
                    state.valveZones.C = true;
                } else {
                    state.valveZones[sched.zone] = true;
                }

                addServerLog('success', `SCHEDULED WATERING: Started schedule "${sched.name}" in Zone ${sched.zone} for ${sched.duration} minutes.`);
                
                // Automatically turn off after duration
                setTimeout(() => {
                    if (state.valveActive && state.autoWater) {
                        state.valveActive = false;
                        state.valveZones.A = false;
                        state.valveZones.B = false;
                        state.valveZones.C = false;
                        addServerLog('info', `SCHEDULED WATERING: Completed ${sched.duration}-minute watering for "${sched.name}". Pump deactivated.`);
                    }
                }, sched.duration * 60000);
            }
        }
    });
}
// Run schedule loop check every 60 seconds
setInterval(iotScheduleLoop, 60000);

// ==========================================================================
// NATIVE HTTP APPLICATION SERVER
// ==========================================================================
const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.json': 'application/json'
};

const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    console.log(`[HTTP] ${method} - ${pathname}`);

    // --- REST API ENDPOINTS ---
    
    // 1. GET /api/dashboard
    if (pathname === '/api/dashboard' && method === 'GET') {
        const logs = readJsonDb('logs.json', []);
        const responseData = {
            sensors: ServerState.sensors,
            thresholds: ServerState.thresholds,
            autoWater: ServerState.autoWater,
            valveActive: ServerState.valveActive,
            valveZones: ServerState.valveZones,
            fluctuate: ServerState.fluctuate,
            logs: logs.slice(0, 15) // send last 15 logs
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(responseData));
    }

    // 2. POST /api/water/trigger
    if (pathname === '/api/water/trigger' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const parsed = JSON.parse(body || '{}');
            ServerState.autoWater = false; // Turn manual mode
            ServerState.valveActive = !!parsed.active;
            
            if (ServerState.valveActive) {
                ServerState.valveZones.A = true;
                ServerState.valveZones.B = true;
                ServerState.valveZones.C = true;
                addServerLog('success', 'MANUAL CONTROL: Activated all watering valves.');
            } else {
                ServerState.valveZones.A = false;
                ServerState.valveZones.B = false;
                ServerState.valveZones.C = false;
                addServerLog('info', 'MANUAL CONTROL: Deactivated all watering valves.');
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, state: ServerState }));
        });
        return;
    }

    // 3. POST /api/water/zone
    if (pathname === '/api/water/zone' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const parsed = JSON.parse(body || '{}');
            const zone = parsed.zone;
            const open = !!parsed.open;

            if (zone && ['A', 'B', 'C'].includes(zone)) {
                ServerState.autoWater = false;
                ServerState.valveZones[zone] = open;
                
                // If any zone is active, main valve is active
                ServerState.valveActive = Object.values(ServerState.valveZones).some(v => v === true);
                
                addServerLog('info', `MANUAL CONTROL: ${open ? 'Opened' : 'Closed'} Zone ${zone} valve.`);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                return res.end(JSON.stringify({ success: true, state: ServerState }));
            }
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Invalid Zone' }));
        });
        return;
    }

    // 4. POST /api/settings/thresholds
    if (pathname === '/api/settings/thresholds' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const parsed = JSON.parse(body || '{}');
            if (parsed.dry !== undefined) ServerState.thresholds.dry = parseInt(parsed.dry);
            if (parsed.wet !== undefined) ServerState.thresholds.wet = parseInt(parsed.wet);
            if (parsed.autoWater !== undefined) ServerState.autoWater = !!parsed.autoWater;
            if (parsed.fluctuate !== undefined) ServerState.fluctuate = !!parsed.fluctuate;

            addServerLog('info', `CONFIG UPDATE: Auto=${ServerState.autoWater}, Dry=${ServerState.thresholds.dry}, Wet=${ServerState.thresholds.wet}`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, state: ServerState }));
        });
        return;
    }

    // 5. GET /api/plants
    if (pathname === '/api/plants' && method === 'GET') {
        const plants = readJsonDb('plants.json', []);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(plants));
    }

    // 6. POST /api/plants
    if (pathname === '/api/plants' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const plants = readJsonDb('plants.json', []);
            const newPlant = JSON.parse(body || '{}');
            newPlant.id = 'p-' + Date.now();
            
            plants.push(newPlant);
            writeJsonDb('plants.json', plants);
            
            addServerLog('success', `NEW PLANT: Registered ${newPlant.name} in Zone ${newPlant.zone}.`);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(newPlant));
        });
        return;
    }

    // 7. DELETE /api/plants
    if (pathname.startsWith('/api/plants/') && method === 'DELETE') {
        const plantId = pathname.substring(12);
        let plants = readJsonDb('plants.json', []);
        const initialLen = plants.length;
        plants = plants.filter(p => p.id !== plantId);
        
        if (plants.length < initialLen) {
            writeJsonDb('plants.json', plants);
            addServerLog('info', 'PLANTS: Deleted a plant entry.');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: true }));
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Plant not found' }));
    }

    // 8. GET /api/schedules
    if (pathname === '/api/schedules' && method === 'GET') {
        const schedules = readJsonDb('schedules.json', []);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify(schedules));
    }

    // 9. POST /api/schedules
    if (pathname === '/api/schedules' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const schedules = readJsonDb('schedules.json', []);
            const newSched = JSON.parse(body || '{}');
            newSched.id = 's-' + Date.now();

            schedules.push(newSched);
            writeJsonDb('schedules.json', schedules);

            addServerLog('success', `NEW SCHEDULE: Set schedule ${newSched.name} at ${newSched.time}.`);
            res.writeHead(201, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(newSched));
        });
        return;
    }

    // 10. DELETE /api/schedules
    if (pathname.startsWith('/api/schedules/') && method === 'DELETE') {
        const schedId = pathname.substring(15);
        let schedules = readJsonDb('schedules.json', []);
        const initialLen = schedules.length;
        schedules = schedules.filter(s => s.id !== schedId);

        if (schedules.length < initialLen) {
            writeJsonDb('schedules.json', schedules);
            addServerLog('info', 'SCHEDULE: Deleted a watering schedule.');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ success: true }));
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Schedule not found' }));
    }

    // --- SENSOR MOCK INTERACTIVE SIMULATION API ---
    if (pathname === '/api/simulator/update' && method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            const parsed = JSON.parse(body || '{}');
            if (parsed.soilMoisture !== undefined) ServerState.sensors.soilMoisture = parseInt(parsed.soilMoisture);
            if (parsed.temperature !== undefined) ServerState.sensors.temperature = parseFloat(parsed.temperature);
            if (parsed.airHumidity !== undefined) ServerState.sensors.airHumidity = parseInt(parsed.airHumidity);
            if (parsed.light !== undefined) ServerState.sensors.light = parseInt(parsed.light);
            if (parsed.fluctuate !== undefined) ServerState.fluctuate = !!parsed.fluctuate;

            // Run check rules immediately
            iotSensorLoop();

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, state: ServerState }));
        });
        return;
    }

    // --- STATIC FILES ROUTER ---
    let filePath = path.join(__dirname, 'my-project', 'dist', pathname === '/' ? 'index.html' : pathname);
    
    // Prevent directory traversal attacks
    const buildDir = path.join(__dirname, 'my-project', 'dist');
    if (!filePath.startsWith(buildDir)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        return res.end('Access Denied');
    }

    const extname = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[extname] || 'application/octet-stream';

    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 - File Not Found</h1>', 'utf-8');
            } else {
                res.writeHead(500);
                res.end(`Server Error: ${error.code}`);
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`🌿 Smart Garden Native Node.js Server is running!`);
    console.log(`🌐 Dashboard URL: http://localhost:${PORT}`);
    console.log(`========================================================`);
});
