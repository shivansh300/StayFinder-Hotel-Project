# StayFinder 🏨

A responsive hotel search and discovery web application that helps users explore, filter, sort, and save hotels across India.

## 🌐 Live Demo

https://gilded-lokum-040ee9.netlify.app/

## ✨ Features

- Search hotels by city
- Filter by price and rating
- Sort by rating, price, name, and city
- Save favorite hotels
- Responsive design
- Pagination
- Hotel details view
- Local storage support

# StayFinder Hotel Search

StayFinder is a responsive frontend project built for the Demo Hotels API assignment. It lets users search, filter, sort, paginate, inspect, and save hotels from the provided API.

## Live API

- API docs: https://demohotelsapi.pythonanywhere.com/
- Hotel list: https://demohotelsapi.pythonanywhere.com/hotels/
- Hotel detail: `https://demohotelsapi.pythonanywhere.com/hotels/{id}/`

## Features

- Live API integration with search, city, price range, rating, sorting, limit, and skip pagination.
- Responsive hotel cards with API images, price, rating, location, and description.
- Hotel detail modal fetched by id with photo gallery and API record link.
- Saved hotels shortlist using browser local storage.
- Loading skeletons, empty state, API error state, and mobile-friendly layout.
- PWA manifest and service worker for the app shell.

## Folder Structure

```text
.
├── index.html
├── dev-server.js
├── manifest.webmanifest
├── service-worker.js
├── package.json
├── src
│   ├── api.js
│   ├── config.js
│   ├── main.js
│   ├── styles.css
│   └── utils.js
└── icons
    ├── icon-192.png
    └── icon-512.png
```

## Run Locally

```bash
npm start
```

Open the printed local URL in your browser. The default port is `4173`; you can change it with `PORT=4200 npm start`.

## GitHub Submission

```bash
git add .gitignore README.md index.html package.json dev-server.js manifest.webmanifest service-worker.js src icons
git commit -m "Build StayFinder hotel search app"
git remote add origin <your-github-repository-url>
git push -u origin master
```
