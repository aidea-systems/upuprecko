# Plot ownership maps – UPU Prečko-zapad and Trogir

Interactive maps of plot ownership: the UPU (urban development plan) Prečko-zapad area in Zagreb, and a group
of plots in k.o. Trogir. The site opens on a start screen with one button per project.

- `app/` – the web app (React + Vite + TypeScript + MapLibre), plus two server functions (`app/api/`,
  `app/server/`) behind the **Update** button: they read the land registry and publish the result. See [app/README.md](app/README.md).
- `upu-precko-zapad-map-data/` – map data as WGS84 GeoJSON: plots (the official cadastral parcels, exactly as
  published by DGU), zones / roads / UPU boundary (from the UPU plan PDF), the untouched cadastre download in
  `official/`, the scripts that build the data in `tools/`, and backups of earlier data versions.
- `trogir-map-data/` – the same for Trogir: the 19 plots of `Identifikacija_čestica_Trogir.xlsx` and the 57
  parcels that border them (shown without a colour), as official cadastral parcels (DGU's "Digital cadastre plan" package for k.o. Trogir, kept in `official/` for the plots
  and everything within 100 m), the outline of the subject plots, the scripts in `tools/`, and
  `ownership_import_report.txt` – what the workbook and OSS say differently.
- `061026_ZK DD Prečko.xlsx` – land-registry (ZK) extract the ownership data was imported from (6 Oct 2026).
- `Kazeta_*_azurirano.xlsx`, `Ulica_*_azurirano.xlsx` – state per OSS on 16 Nov 2026 for D4, M1-2, M1-4, M1-6,
  M2-1, M2-3, Ulica 1B and Ulica 3; the ownership data of those plots was updated from them.

## Run

```
cd app
npm install
npm run dev     # http://localhost:5173 – start screen; the maps are at /precko and /trogir
npm test
```

Ownership data entered in the app is saved to `app/data/ownership.json` (Trogir: `app/data/ownership.trogir.json`).
On the deployed site the **Update** button commits that file to `main` – run `git pull` before editing it locally.
