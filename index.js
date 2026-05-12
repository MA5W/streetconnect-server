const express = require('express');
const admin = require('firebase-admin');
const app = express();

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

app.use(express.raw({ type: 'image/jpeg', limit: '5mb' }));

app.post('/api/upload', async (req, res) => {
  try {
    const deviceId = req.headers['x-device-id'] || 'Unknown Device';
    const location = req.headers['x-location'] || 'Unknown Location';
    const imageBuffer = req.body; 
    
    if (!imageBuffer || imageBuffer.length === 0) return res.status(400).send('No image');

    // 1. THE HOTSPOT DETECTOR (New Logic!)
    // Check how many times this specific pole has asked for help recently
    const snapshot = await db.collection('HelpRequests').where('deviceId', '==', deviceId).get();
    
    // If the pole has been pressed 2 or more times already, flag it as a priority hotspot!
    const isPriority = snapshot.size >= 3; 

    // 2. Convert to Base64
    const base64Image = `data:image/jpeg;base64,${imageBuffer.toString('base64')}`;

    // 3. Save to Database with the new fields
    await db.collection('HelpRequests').add({
      deviceId: deviceId,
      location: location,
      imageBase64: base64Image, 
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      status: 'pending',     // Starts as pending
      isPriority: isPriority // True or False based on our Hotspot Detector
    });

    console.log(`Saved! Priority: ${isPriority}`);
    res.status(200).send('Upload complete');

    // 4. Privacy Shredder (7 Days)
    const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const allDocs = await db.collection('HelpRequests').get();
    allDocs.forEach(async (doc) => {
      const data = doc.data();
      if (data.timestamp && (now - data.timestamp.toDate().getTime() > SEVEN_DAYS)) {
        await db.collection('HelpRequests').doc(doc.id).delete();
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).send('Server Error');
  }
});

app.listen(process.env.PORT || 3000, () => console.log(`Server Running`));
