# RailDesk

**Railway route management in C** · [Live demo](https://priyanshu290508.github.io/RailDesk/) · [Demo dashboard](https://priyanshu290508.github.io/RailDesk/index.html?app=1) · [Windows setup](#windows) · [Docker](#docker) · [MIT license](LICENSE)

RailDesk is a mini project for planning railway routes, managing stations and tracks, and keeping a daily timetable up to date. It uses a weighted graph to answer two questions that can have different answers — **which route is shortest, and which is fastest?**

Try **Ahmedabad → Ratlam** in the [route finder](https://priyanshu290508.github.io/RailDesk/landing.html). On the original sample network, taking the direct track adds 28 km but saves 85 minutes.

| Mode | Path | Distance | Travel time |
| --- | --- | ---: | ---: |
| Shortest | Ahmedabad → Vadodara → Dahod → Ratlam | 362 km | 5 h 30 min |
| Fastest | Ahmedabad → Ratlam | 390 km | 4 h 05 min |

> RailDesk uses illustrative data for academic demonstrations. Distances, routes and schedules are unsuitable for real travel planning.

## Choose how to run RailDesk

| | [GitHub Pages demo](https://priyanshu290508.github.io/RailDesk/) | Full application |
| --- | --- | --- |
| Setup | Open the link in a browser | Build the C server on Windows or Linux, or run Docker |
| Route calculation | JavaScript in the browser | Dijkstra’s algorithm in [network.h](network.h) |
| Saved changes | Local to the browser | Stored in the server’s `rail.dat` file |
| Sign-in | Simulated with browser storage | Server-issued session cookie |
| Best for | Exploring the interface | Demonstrating C, sockets, file handling and tests |

**Demo credentials** — username `admin`, password `Rail@123`. The browser demo uses public credentials. Use sample data only.

## Features

- **Landing page** — explore an animated network map, compare routes without signing in and follow a step-by-step visualization of Dijkstra’s algorithm.
- **Dashboard** — review station counts, open tracks, daily trains, total track distance and services affected by closures.
- **Route planner** — choose two stations, switch between distance and time, inspect the highlighted path and schedule a train along it.
- **Stations and tracks** — edit station codes and map positions, connect stations, set travel times, and close or reopen tracks.
- **Timetable** — inspect ordered stops and arrival times, including next-day arrivals. Replan affected trains while preserving their original stops until you save.
- **Project details** — fill in the student, enrollment, college, department and guide fields on the landing page. These fields are saved in the current browser.

## Quick start

[Download the ZIP](https://github.com/Priyanshu290508/RailDesk/archive/refs/heads/main.zip) and extract it, or clone the repository.

```sh
git clone https://github.com/Priyanshu290508/RailDesk.git
cd RailDesk
```

Run commands from the repository root so the server can find the HTML, CSS, JavaScript and font files.

### Windows

1. Install MinGW-w64 GCC or Visual Studio 2022 with **Desktop development with C++** and a Windows SDK. See [START-HERE.txt](START-HERE.txt) for compiler setup.
2. Double-click [Start-RailDesk.bat](Start-RailDesk.bat). It builds the C programs, runs the tests and launches the server.
3. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/) if the browser does not open automatically. Keep the terminal open while using RailDesk.

For a manual build in PowerShell with MinGW-w64 GCC on your PATH, use the commands below. This also links BCrypt explicitly if the launcher reports an unresolved `BCryptGenRandom` symbol.

```powershell
gcc -std=c11 -O2 -Wall -Wextra tests.c -o RailTests.exe
.\RailTests.exe
gcc -std=c11 -O2 -Wall -Wextra server.c -o RailDesk.exe -lws2_32 -lbcrypt -lshell32
.\RailDesk.exe
```

### Linux

With GCC installed, compile and run the test suite, then start the server.

```sh
gcc -std=c11 -O2 -Wall -Wextra tests.c -o railtests
./railtests
gcc -std=c11 -O2 -Wall -Wextra server.c -o raildesk
./raildesk
```

Open [http://127.0.0.1:10000/](http://127.0.0.1:10000/). Press **Ctrl+C** to stop the server.

### Docker

The [Dockerfile](Dockerfile) uses GCC 14 and runs the routing tests during the image build.

```sh
docker build -t raildesk .
docker run --name raildesk-demo -p 127.0.0.1:10000:10000 raildesk
```

Open [http://127.0.0.1:10000/](http://127.0.0.1:10000/). To reuse a stopped container and its saved network, run `docker start -a raildesk-demo`. Removing the container also removes its unbacked-up data.

## Demonstrate a track closure

Start with the original **10 stations, 12 tracks, 6 daily trains and 2,373 km of track**.

1. Sign in and open **Route planner**. Find the shortest path from Ahmedabad to Mumbai Central. It runs through Vadodara, Surat and Borivali, covering 493 km in 6 h 20 min.
2. In **Tracks**, close the Ahmedabad ↔ Vadodara connection.
3. Open **Timetable**. Trains that still use the closed track show **Needs replan**.
4. Repeat the route search. The new path leaves Ahmedabad via Ratlam.
5. Open an affected train, select **Edit & replan** and save. Reopening the original track makes it available for future searches. The train keeps its saved detour until you replan it again.

## How the C implementation works

Each station has a stable numeric ID. A symmetric adjacency matrix stores the distance, travel time and closure status of each two-way track. A scheduled train stores its departure time and an ordered list of station IDs.

Dijkstra’s algorithm starts with a cost of zero at the origin. It repeatedly selects the unvisited station with the lowest known cost, skips closed tracks and updates neighbouring stations whenever it finds a cheaper path. The predecessor array reconstructs the route in travel order. Changing the weight from kilometres to minutes switches the optimization goal.

For **V** station slots, the linear scans take **O(V²)** time. The matrix uses **O(V²)** space, and each route search uses **O(V)** additional space.

| File | Responsibility |
| --- | --- |
| [network.h](network.h) | Sample network, graph operations, route calculation, validation and binary storage |
| [server.c](server.c) | HTTP requests, page routing, sessions and JSON responses |
| [platform.h](platform.h) | Windows and POSIX socket setup, timeouts and session randomness |
| [landing.html](landing.html), [landing.css](landing.css), [landing.js](landing.js) | Public page, SVG map, route demo and algorithm visualization |
| [index.html](index.html), [style.css](style.css), [app.js](app.js) | Sign-in, dashboard, management forms and browser demo |
| [tests.c](tests.c) | Route selection, duplicate codes, deletion safeguards, closures, replanning and disconnected paths |

## HTTP interface

These routes are available when the C server is running.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Public landing page |
| GET | `/login` | Sign-in page |
| GET | `/dashboard` | Dashboard, with a redirect to sign-in for unauthenticated visitors |
| GET | `/api/public` or `/api/public/stats` | Network statistics, topology and sign-in status |
| GET | `/api/public/route?from=1&to=6&mode=0` | Calculate a path using station IDs. Use `0` for distance or `1` for time |
| POST | `/api` | Sign-in, sign-out and authenticated operations using the `X-Rail: 1` header and pipe-separated commands |

For example, the shortest Ahmedabad–Ratlam query returns the following result on the original network.

```json
{"path":[1,2,7,6],"km":362,"minutes":330}
```

## Configuration and limits

- **Port** — set `PORT` to override the default of `8080` on Windows or `10000` on Linux. The server binds to all interfaces. Restrict network access when running a local demo.
- **Password** — set `RAIL_PASSWORD` before starting the server to override the sample password. The username remains `admin`. One administrator session is active at a time and expires after eight hours.
- **Data** — the first saved edit creates `rail.dat` in the working directory. Stop the server and rename that file to keep a backup and restore the sample network on restart. The binary format depends on the C structure layout.
- **Model** — the current limits are 63 stations and 128 trains. Travel times are symmetric, with zero dwell time at intermediate stops. The planner finds paths through the track network, independently of scheduled passenger services.
- **Hosting** — the static preview is configured for GitHub Pages. The full app needs a running C process and writable storage. Uploading the repository as a static site to Vercel will not start the C server.

## Author and license

Maintained by [Priyanshu290508](https://github.com/Priyanshu290508). Released under the [MIT License](LICENSE).
