# Hostport examples

Three small Node.js applications, each with its own [Blueprint](blueprints). Try one locally or deploy it to a new Hostport project. All three have English and Swedish interfaces and use sample customers.

| App | Try it | Deployed resources |
| --- | --- | --- |
| [Pensel](public/quote) | Turn a painting enquiry into an editable quote, then approve it as the customer. | [Web app](blueprints/quote/hostport.yaml) |
| [Nattström](public/charge) | Pick an electricity area and departure time to compare overnight charging costs. | [Web app](blueprints/charge/hostport.yaml) |
| [Fjällvik](public/returns) | Exchange a jacket, restock the original and dispatch the replacement. | [Web app and private PostgreSQL database](blueprints/returns/hostport.yaml) |

## Run locally

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm test
npm start
```

Open [the examples](http://localhost:3000/) or go directly to [/quote/](http://localhost:3000/quote/), [/charge/](http://localhost:3000/charge/) or [/returns/](http://localhost:3000/returns/). Add `?lang=sv` for Swedish. Set `EXAMPLE` to one of `quote`, `charge` or `returns` to expose just that app.

For a self-contained offline copy, run `npm run preview:build` and open `preview/index.html`. The preview uses example spot prices and holds exchange state in the page.

## Deploy one app with a Blueprint

Sign in with the Hostport CLI and check the active organization. If working from a fork, change the repository URL and branch in your chosen Blueprint before applying it.

Use a new project for each app. The following example deploys Pensel. Substitute `charge` or `returns` for `quote` to deploy either of the others.

```sh
set -e
app=quote
hostport login
hostport org list
hostport project create "example-$app" --region hel-1
hostport blueprint validate --path "blueprints/$app" --against-project
hostport blueprint plan --path "blueprints/$app" || test "$?" -eq 5
hostport blueprint apply --path "blueprints/$app"
hostport apps get "$app"
```

The CLI selects the new project when it creates it. A plan exit code of 5 means changes are pending. Review the resources and costs before confirming. Once the build is ready, use the platform address from `hostport apps get`. Approval requests or GitHub access restrictions may need attention in your organization.

Each Blueprint configures one Node.js web app in `hel-1` with public HTTPS access, the Pay as you go plan, one instance at most, and a five-minute idle timeout. Push deployment is switched off. To publish code changes after pushing, run `hostport deploy "$app" --wait` in that app's project. Apply the Blueprint again for configuration changes.

Fjällvik also provisions a billable PostgreSQL database. The database can incur costs while the web app is idle. Remove the example resources when you finish. Review the project before deleting anything.

## How the examples work

### Pensel

Enter one job per line, for example `Paint 38 m² of walls` or `Måla 3 innerdörrar`. Use whole quantities. A [nearest-neighbour classifier](public/quote/estimate.js) compares short sequences of letters against English and Swedish examples for walls, ceilings, doors and skirting boards. It leaves out uncertain lines and flags the draft for review. Quantities and unit prices determine the total.

The browser runs the classifier and keeps the enquiry on the device. Edit the prices or add missed work before previewing. Approval changes the local view only. Nothing is signed, sent or billed.

### Nattström

The [price service](lib/prices.js) requests the latest complete overnight period from [Elpriset just nu](https://www.elprisetjustnu.se/elpris-api) and caches it for ten minutes per area. When tomorrow's prices are unavailable, it tries the previous night. An unavailable or incomplete feed leads to labelled sample prices.

The [planner](public/charge/planner.js) checks every possible quarter-hour start from 18:00 in Stockholm time. It compares a continuous charge against starting immediately, accounting for a partial last quarter and clock changes. The model assumes a 60 kWh battery and constant power. It excludes grid fees, taxes, markups and losses. It does not operate a charger.

### Fjällvik

Each tab gets a sample order with its own stock. The [order rules](public/returns/order.js) allow one reservation, followed by receipt and dispatch. The [storage layer](lib/exchanges.js) handles concurrent requests using a PostgreSQL transaction and a unique order key. The server stores sizes, quantities, the reason code and progress. Reset starts a fresh order. A cleanup runs on startup and once a minute while the app runs, removing stale orders after 24 hours and keeping the newest 5,000.

The Blueprint injects `DATABASE_URL` and sets `REQUIRE_DATABASE=true`. The order endpoint returns 503 while waiting for the attachment. Locally, omit both variables for in-memory storage or point `DATABASE_URL` at a dedicated sample database. To exercise the PostgreSQL test, set `TEST_DATABASE_URL` to an isolated disposable database before running `npm test`. The test creates a table and runs cleanup.

The warehouse controls deliberately share a demo session with the customer. Real stores need authenticated users, staff permissions and integration with their inventory system.
