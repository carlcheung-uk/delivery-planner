[Live demo](https://carlcheung-uk.github.io/delivery-planner/)

## Problem

A small UK distribution depot starts the day with more drops than any one van should take. Each order has a weight, a pallet count and a delivery window. Each van has a kilogram limit, a pallet deck, a shift and a cost per mile. Pack a van too tightly, send it the long way round, or ignore a morning window, and the plan runs late or over budget.

## What it does

Delivery Planner is an in-browser sample of that job for a fictional Midlands depot. You drag orders onto vans (or tap to assign on a phone), reorder the stops, and watch load, miles, cost, on-time rate and a plan score update as you go. Auto-plan builds a comparison with a priority and time-window heuristic that refuses to exceed capacity. Reset clears the board, New random day deals a fresh set of orders, and Export run sheet opens a printable sheet for each van. There is no sign-up, no map-tile service and no data leaves the browser. Customers, the depot and the company are made up.

## Tools used

TypeScript, React and Vite. Vitest checks the planning rules. GitHub Actions deploys the site to GitHub Pages. Built by Carl Cheung using AI tools.

## Run checks

```
npm ci
npm test
npm run build
```

The production build uses relative asset paths so the site can be hosted as a GitHub Pages project.
