---
name: verify
description: Check that Alabaster still loads and works after a change to index.html or data.js. Use before calling a change to the page done, and whenever asked to verify the app.
---

# Verify Alabaster

1. `python scripts/check.py` prints "Alabaster check passed."
2. Serve the folder and confirm the page and its data load:
   ```bash
   python3 -m http.server 8611 >/dev/null 2>&1 &
   sleep 1
   curl -s -o /dev/null -w '%{http_code}\n' localhost:8611/index.html   # 200
   curl -s -o /dev/null -w '%{http_code}\n' localhost:8611/data.js      # 200
   ```
3. If a browser is available, open http://localhost:8611, click every tab, open one closet piece and one outfit, and check the console has no errors. Saving over http tries GitHub, so don't press Save here.
4. Stop the server. Report what you ran and what you saw; if a step could not be done, say which.
