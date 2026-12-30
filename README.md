# Hostport examples

Three small Node.js applications, each with its own [Blueprint](blueprints). Try one locally or deploy it to a new Hostport project. All three have English and Swedish interfaces and include sample data.

| App | Try it | Deployed resources |
| --- | --- | --- |
| [Mellantid](public/race) | Follow three runners over 15 km. Check the standings and compare their pace. | [One public app, two private services, a private function and Events](blueprints/race/hostport.yaml) |
| [Nattström](public/charge) | Pick an electricity area and departure time to compare overnight charging costs. | [Web app](blueprints/charge/hostport.yaml) |
| [Fjällvik](public/returns) | Exchange a jacket, restock the original and dispatch the replacement. | [Web app and private PostgreSQL database](blueprints/returns/hostport.yaml) |

## Run locally

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm test
npm start
```

Open [the examples](http://localhost:3000/) or go directly to [/race/](http://localhost:3000/race/), [/charge/](http://localhost:3000/charge/) or [/returns/](http://localhost:3000/returns/). Add `?lang=sv` for Swedish. Set `EXAMPLE` to one of `race`, `charge` or `returns` to expose just that app.

For a self-contained offline copy, run `npm run preview:build` and open `preview/index.html`. The preview uses example spot prices and holds exchange state in the page.

## Deploy one app with a Blueprint

Sign in with the Hostport CLI and check the active organization. If working from a fork, change the repository URL and branch in your chosen Blueprint before applying it.

Use a new project for each app. The following example deploys Mellantid. Substitute `charge` or `returns` for `race` to deploy either of the others.

```sh
set -e
app=race
hostport login
hostport org list
hostport project create "example-$app" --region hel-1
hostport blueprint validate --path "blueprints/$app" --against-project
hostport blueprint plan --path "blueprints/$app" || test "$?" -eq 5
hostport blueprint apply --path "blueprints/$app"
hostport apps get "$app"
```

The CLI selects the new project when it creates it. A plan exit code of 5 means changes are pending. Review the resources and costs before confirming. Once the build is ready, use the platform address from `hostport apps get`. Approval requests or GitHub access restrictions may need attention in your organization.

The web apps run Node.js 24 in `hel-1` with a five-minute idle timeout and one instance per service. The public apps use the web application firewall with a per-client rate limit of 15 requests per second and a burst of 30. Public traffic can still keep an app awake or consume bandwidth. See [OWASP’s guidance on resource consumption](https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/) for additional controls. Check usage and costs. Fjällvik’s database is billed separately even while the app is idle.

Web apps have automatic Git deployments disabled. For a code change, push your revision and run `hostport deploy <name> --wait` for each affected web app in its project. Apply the Blueprint again for configuration changes.

## How the examples work

### Mellantid

Three fictional runners cross timing mats at 5, 10 and 15 km. The [replay](public/race/app.js) starts with [sample results](public/race/model.js). To exercise the deployed services, select the race project in the CLI and publish one recording from an authenticated account.

```sh
run=$(date +%s)
hostport events publish timing race.recorded \
  "{\"run\":$run,\"splits\":[[1132,2271,3388],[1116,2266,3405],[1123,2284,3419]]}" \
  --id "recorded-$run"
```

Rows are cumulative times in seconds for bibs 42, 17 and 86, in that order. Use a larger run number for each new recording.

1. The private [function](handler.mjs) checks the three splits for each runner and publishes `race.timed`.
2. Events delivers that recording to two [private services](lib/race.js). One ranks runners at each mat, the other calculates minutes per kilometre for each section. They publish `race.standings` and `race.pace` independently.
3. The public app has a receive-only attachment. It checks signed deliveries, keeps the newest complete result and waits for both halves of a new run before switching. Reload to see the run number above the race name or read `GET /api/race`. Run zero is the sample shown after a restart or scale-to-zero.

The browser reads once. All replay controls are local. Only authenticated publishers can submit recordings. There is no timer. Each delivery gets at most three attempts and outgoing event IDs stay the same on retries. The function has monthly limits of 100 invocations and 100 GB-seconds. These limits apply to the function alone.

Run `node --test test/race.test.js` for a local exercise of the function, signed deliveries and independent services with an in-memory transport.

### Nattström

The [price service](lib/prices.js) requests the latest complete overnight period from [Elpriset just nu](https://www.elprisetjustnu.se/elpris-api) and caches it for ten minutes per area. When tomorrow's prices are unavailable, it tries the previous night. An unavailable or incomplete feed leads to labelled sample prices.

The [planner](public/charge/planner.js) checks every possible quarter-hour start from 18:00 in Stockholm time. It compares a continuous charge against starting immediately, accounting for a partial last quarter and clock changes. The model assumes a 60 kWh battery and constant power. It excludes grid fees, taxes, markups and losses. It does not operate a charger.

### Fjällvik

At startup, the [stock loader](lib/exchanges.js) initializes five sizes in a private PostgreSQL database if the table is empty, loads stock and closes the connection. `GET /api/stock` serves the snapshot from memory. Each tab makes a local copy. The [order rules](public/returns/order.js) allow one reservation, followed by receipt and dispatch. Reload or reset to start again. Visitors cannot change the database, send parcels or initiate payments.

The Blueprint injects `DATABASE_URL` and sets `REQUIRE_DATABASE=true`. While the attachment is missing, the endpoint returns 503 and the browser labels the sample stock. Locally, omit both variables for the built-in stock. To exercise PostgreSQL, set `TEST_DATABASE_URL` to an isolated disposable database before running `npm test`. The test creates and seeds `demo_stock`.
