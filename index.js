const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const { GoogleGenAI } = require('@google/genai');
const XLSX = require('xlsx');
const qrcode = require('qrcode-terminal');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

function ambilDatek() {
    try {
        const wb = XLSX.readFile('database.xlsx');
        const sheet = wb.SheetNames[0];
        return XLSX.utils.sheet_to_json(wb.Sheets[sheet]);
    } catch (err) {
        console.error('File database.xlsx belum ada:', err);
        return [];
    }
}

async function mulaiBot() {
    const { state, saveCreds } = await useMultiFileAuthState('sesi_wa');
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: true
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
            console.log('\n--- SCAN QR CODE INI MENGGUNAKAN WA HP ANDA ---\n');
            qrcode.generate(qr, { small: true });
        }
        if (connection === 'close') {
            const reconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (reconnect) mulaiBot();
        } else if (connection === 'open') {
            console.log('\n>>> BOT WA DATEK AKTIF & SIAP DIGUNAKAN <<<\n');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const pesan = m.messages[0];
        if (!pesan.message || pesan.key.fromMe) return;

        const teks = (pesan.message.conversation || pesan.message.extendedTextMessage?.text || '').toLowerCase();
        
        if (teks.includes('detail') || teks.includes('rak') || teks.includes('kontrak') || teks.includes('pelanggan')) {
            const data = ambilDatek();
            const prompt = `Basis data Excel:\n${JSON.stringify(data)}\n\nPertanyaan: "${teks}"\nJawab secara ringkas dan rapi dalam format poin WhatsApp.`;

            try {
                const response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: prompt,
                });
                await sock.sendMessage(pesan.key.remoteJid, { text: response.text });
            } catch (err) {
                console.error(err);
                await sock.sendMessage(pesan.key.remoteJid, { text: 'Terjadi kendala saat membaca data.' });
            }
        }
    });
}

mulaiBot();
