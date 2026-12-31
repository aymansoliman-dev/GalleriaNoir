# Galleria Noir

> An elegant dark gallery with infinite scroll

A beautiful photo gallery with a dark theme that creates the illusion of infinite scrolling. Drag around to explore endless photos that loop seamlessly in all directions.

## Design
![Design](design/Galleria-Noir-Design.PNG)

## ✨ What makes it special

- **Infinite scrolling** - Navigate endlessly in any direction
- **Dark theme** - Elegant black design with smooth animations
- **Drag navigation** - Drag with mouse or touch, with momentum
- **Image categories** - Browse nature, food, travel, and fashion
- **Search** - Find specific photos by keyword
- **Full screen preview** - Click or press Enter on any photo to see it large

## 🚀 How to run it

1. **Get a free API key** from [Unsplash](https://unsplash.com/developers)
   - Create an Unsplash account
   - Go to [Unsplash Developers](https://unsplash.com/developers)
   - Create a new application
   - Copy your **Access Key** (not the Secret Key)

2. **Add the key to your environment.** Copy `.env.example` to `.env` and fill it in:
   ```bash
   VITE_UNSPLASH_ACCESS_KEY=your-unsplash-access-key-here
   ```

3. **Install dependencies and start the dev server:**
   ```bash
   npm install
   npm run dev
   ```

4. **Build for production** (output goes to `dist/`):
   ```bash
   npm run build
   ```

If the key is missing, the gallery shows a clear message instead of failing silently.

> **Note**: The Unsplash API provides high-quality, free photos from talented photographers around the world. The free tier includes 50 requests per hour, which is perfect for development and personal use.

## 🎮 How to use

- **Navigate**: Drag anywhere to move around, or use the mouse wheel / trackpad
- **Categories**: Open the menu and pick nature, food, travel, or fashion
- **Search**: Type a keyword and press Enter, or click the search icon
- **Preview**: Click a photo (or focus it and press Enter) to see it full size; click it again or press Escape to close
- **Home**: Click the logo to return to the featured view
- **Keyboard**: Escape closes the preview, the menu, and the content-filter dialog

## 🛡️ Content safety

Searches are sent to Unsplash with `content_filter=high`, and a small client-side guard blocks clearly explicit terms before a request is made. Anything shown on screen is built with DOM APIs (`textContent`) so search terms and API data are never interpreted as HTML.

## 🔒 Security headers

`vercel.json` adds baseline response headers (nosniff, referrer policy, HSTS, permissions policy, and a Content-Security-Policy limited to self, Google Fonts, and Unsplash).

## 🛠️ Built with

- Vanilla JavaScript
- CSS Grid
- GSAP animations
- Unsplash API
- Vite

---

## 👨‍💻 Author

**Ayman Soliman**
- Portfolio: [bento.me/ayman-soliman](https://bento.me/ayman-soliman)
- GitHub: [@aymansoliman-dev](https://github.com/aymansoliman-dev)
- Frontend Mentor: [@aymansoliman-dev](https://www.frontendmentor.io/profile/aymansoliman-dev)
