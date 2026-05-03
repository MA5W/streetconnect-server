const express = require('express');
const admin = require('firebase-admin');
const app = express();

// 1. Initialize Firebase Admin
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

app.use(express.raw({ type: 'image/jpeg', limit: '5mb' }));

app.post('/api/upload', async (req, res) => {
  try {
    const deviceId = req.headers['x-device-id'] || 'Unknown Device';
    const location = req.headers['x-location'] || 'Unknown Location';
    const imageBuffer = req.body; 
    
    if (!imageBuffer || imageBuffer.length === 0) {
      return res.status(400).send('No image data received');
    }

    // 2. Convert the raw image into a Base64 text string
    const base64Image = `data:image/jpeg;base64,${imageBuffer.toString('base64')}`;

    // 3. Save directly to Firestore Database
    await db.collection('HelpRequests').add({
      deviceId: deviceId,
      location: location,
      imageBase64: base64Image, 
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      status: 'pending'
    });

    console.log(`Success! Request from ${deviceId} saved to Firestore.`);
    res.status(200).send('Upload complete');

    // 4. THE FREE PRIVACY SHREDDER 
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const snapshot = await db.collection('HelpRequests').get();
    
    snapshot.forEach(async (doc) => {
      const data = doc.data();
      if (data.timestamp) {
        const docTime = data.timestamp.toDate().getTime();
        if (now - docTime > SEVEN_DAYS_MS) {
          await db.collection('HelpRequests').doc(doc.id).delete();
          console.log(`Privacy Shredder: Deleted old record -> ${doc.id}`);
        }
      }
    });

  } catch (error) {
    console.error('Error handling upload:', error);
    res.status(500).send('Internal Server Error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`StreetConnect Server running on port ${PORT}`);
});
