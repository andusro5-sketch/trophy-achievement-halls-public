# Your own Trophy & Achievement Halls — start here

**The easy way (Windows):** [download the program](https://github.com/andusro5-sketch/trophy-achievement-halls-public/releases/latest/download/Trophy.and.Achievement.Halls.exe) and double-click it. The steps below are for the browser version.

## 1. Start it
- **Windows:** double-click `start.bat`. **Mac/Linux:** open a terminal in this folder and run `node server.js`.
- You need Node 18 or newer (free from nodejs.org). Nothing else to install.
- Your browser opens at http://localhost:3000. Keep the black window open while you visit.

## 2. Build your museum
The start screen has four accounts: PlayStation, RetroAchievements, Steam and Xbox. **You only need one to get in.**
1. Fill in the accounts you have. Each one shows where to find its code or key.
2. Tick **Skip** next to the ones you don't want.
3. Press **Build my museum**.

**Want to add one later?** Open `my-settings.txt` in this folder. It already has blank lines for everything. Fill in the account's two lines, save the file and refresh the museum page. The new hall builds while you walk around.

### Getting your PlayStation access code
The access code (called an *NPSSO*) is a 64-character code Sony gives your logged-in browser. It works like a password for your trophy data, so **never post it or send it to anyone**. It expires after about two months.
1. In your browser, sign in at https://www.playstation.com (your normal account).
2. In the same browser, open this address: https://ca.account.sony.com/api/v1/ssocookie
3. You will see a short line of text like `{"npsso":"xxxxxxxx…"}`. Copy only the 64 characters between the quotes.
4. Paste them into the **access code** box on the start screen with your PSN ID and press **Build**.
The code stays on your own computer (it is only used to talk to Sony) and is not saved in the museum files.

## 3. If something goes wrong
- *"Could not open that museum"* or *"no games"*: the build did not finish. Press **Change player**, then **Build**, to try again.
- *An account "did not finish"*: you can still explore the rest. Check that account's code or key and try again later.
- Slow or choppy: use the **Quality** button (Low) and close other tabs.
- Want a different music/headset/console model? See `models/README.txt`.
