# POPULARITY VISION
## Run
Node 18+. `npm install`, then `npm start`, open http://localhost:3000 in Chrome or Edge. `npm test` checks gesture logic.
Internet is needed on first camera start to download Google's hand model.
## Deploy (Render)
New Web Service from your repo. Build: `npm install`. Start: `npm start`. HTTPS is provided, which the camera requires.
## Environment variables
`GOOGLE_CLIENT_ID` (Gmail), `GEMINI_API_KEY` (spoken AI answers, free), optional `AI_MODEL` and `PORT`. All features without a key still work.
Example: `GOOGLE_CLIENT_ID=xxx GEMINI_API_KEY=yyy npm start`
## Gestures
Pinch: grab and move. Open palm: rotate. Two hands: scale and twist. Fist: hold. Point: select (point away to deselect).
## Limits
- Visual and action commands are keyword matching; only general questions use AI.
- The skeleton is a procedural point cloud, not an anatomical scan.
- One object per mode. Pinch acts on it while selected.
- Camera tracking needs testing on a real device.

## Voice assistant (Chrome or Edge)
Press Start voice. Try "what are my updates", "call Ram", "send mail to Ram saying I will be late". Each asks first; only "yes" (or the Yes button) continues.
Chrome sends voice audio to its speech service.
- Updates means unread Gmail. Phone and app notifications cannot be read by a web page.
- Calls open your computer or phone's calling app, where you may need to press call.
## Gmail setup
In Google Cloud Console: enable the Gmail API, set up the consent screen and add yourself as a test user, create an OAuth client ID of type Web application, and add http://localhost:3000 (and your Render URL) as authorised JavaScript origins. Set it as GOOGLE_CLIENT_ID.

## Free AI key
Sign in at https://aistudio.google.com, choose Get API key, and do not enable billing. Set it as GEMINI_API_KEY. The free tier has usage limits, and Google may use what you send to improve its products, so don't say private things.
While voice is on, any speech that isn't a command is sent to the AI as a question.

## Phone
The camera and microphone need HTTPS, so deploy first (Render has a free plan; add GEMINI_API_KEY under Environment) and open the https address on your phone. A phone cannot use your computer's localhost.
Android Chrome is the best choice. Voice input on iPhone may be unreliable; type instead if so.
Prop the phone up with the front camera facing you so both hands are free. Without the camera, drag to rotate and use two fingers to zoom.
