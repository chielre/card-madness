
<p align="center"><img src="https://chielreijnen.nl/cardmadness/logo.png" width="200" alt="Logo"></p>
<p align="center">
<a href="https://github.com/chielre/card-madness/issues">
    <img alt="GitHub Issues or Pull Requests" src="https://img.shields.io/github/issues/chielre/card-madness">
</a>
 <a href="https://github.com/chielre/card-madness/graphs/contributors">
    <img src="https://img.shields.io/github/contributors-anon/chielre/card-madness?color=yellow&style=flat-square" alt="contributors" style="height: 20px;">
</a>
<img alt="GitHub package.json version" src="https://img.shields.io/github/package-json/v/chielre/card-madness">
<a href="https://github.com/chielre/card-madness/blob/master/LICENSE">
    <img src="https://img.shields.io/github/license/chielre/card-madness?color=91bf09" alt="License">
</a>
</p>

A **mad** HTML5 multiplayer card game based on Card Against Humanity. Built in **Vue 3**, **GSAP**, **Node.js** and **Socket.IO**.

> [!IMPORTANT]
> Card Madness is currently under active development. Our current focus is on making the repository easy to install on other devices. Please open an issue if you encouter problems.
 
## Why?
So far, I haven’t found a good, modern, and easy way to play Cards Against Humanity with friends online. Existing solutions require you to register, pay, or are limited in the features they offer. That’s why I decided to build another clone that does exactly what it promises, for free.

## Features

- [x] Create and join lobbies for free, without registration
- [x] [Community driven card packs](https://github.com/chielre/card-madness-packs)
- [x] Customizable game settings
- [x] Personalised experience based on player names
- [x] Scoreboard and game results
- [x] Blank cards
- [ ] Pack editor / creator
- [x] Multi language gameplay
- [x] First CZAR selection following the official rules (and more)
- [ ] Quick & Easy installation


## Getting Started
This repository contains the client. The game server lives in its own repository: [card-madness-server](https://github.com/chielre/card-madness-server). You need both to play.

You'll need NodeJS. Go to the [official Node.js website](https://nodejs.org/), download the installer and follow the steps to install NodeJS on your device.

### Client installation
1. Install dependencies
    ```BASH
    npm install
    ```

2. Copy `.env.example` to `.env` and set `VITE_WS_SERVER_URL` to the address of your server (default: `http://localhost:3001`)
    ```BASH
    cp .env.example .env
    ```

3. Build the client:
    ```BASH
    npm run build
    ```

    Or start a development server:
    ```BASH
    npm run dev
    ```

### Server installation
Clone [card-madness-server](https://github.com/chielre/card-madness-server) and start it (Node.js 20 or newer):

```BASH
git clone https://github.com/chielre/card-madness-server.git
cd card-madness-server
npm install
cp .env.example .env
npm run install-packs
npm run start
```

The server must allow the address of your client: set it in `SERVER_WS_ORIGINS` in the `.env` of the server.

If the server is behind a proxy, forward `/packs/` as well as `/socket.io/`: the clients download the cards, images and music of the packs from the server.


## Install packs
You are free to create, use and sell your own packs without restriction. Our official community packs are **strictly non-commercial** and therefore not bundled with this repository. In a non-commercial context, you may install [our community packs](https://github.com/chielre/card-madness-packs) via the following command in the folder of the server: 

```BASH
npm run install-packs
```

Restart the server after installing or updating packs. The client gets them from the server, so you don't have to install or build anything there.



## AI Disclaimer
For this project (Card Madness), I use as a experienced webdeveloper AI tools in a supportive role: Suno for music creation, Codex for code suggestions, and ChatGPT for productivity and inspiration. While these tools influence the overall product, all design decisions including UI/UX, front and back-end code, and final responsibility remain entirely my own. 
This project serves as an experiment to explore how AI can support me as a developer in a controlled and safe environment. This project is provided as-is; please make a considered and informed decision about its use.
