# About This Version

A personal version of [Actual Budget](https://github.com/actualbudget/actual):
the official releases plus the changes below. It is not affiliated with the
official project. Please report problems with Actual itself there, not here.

## Custom changes

| Change                                                  | Why                                                                                                                    |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Net Payment and Net Deposit totals in custom reports    | The totals row netted all rows together, so one row could offset another and the total did not match the rows above it |
| "Show change" option for custom report tables over time | Shows the amount and percentage change from the previous interval                                                      |
| `.github/workflows/` holds only the `fork-*` workflows  | The official workflows need runners and secrets this fork does not have                                                |
| `deploy/` and this file                                 | Merging releases, and running and updating the Docker container                                                        |

"Show change" adds a database migration
(`1794272910184_add_show_change_report_setting.sql`). **A budget opened in this
version may be refused by the official app afterwards**, so only open copies
until switching for good.

## Rules

- The official history is not in this repository. Each release is one commit,
  "Official release vX.Y.Z", made by `deploy/merge-release.sh`. Never push
  official branches or tags here: their commit messages link to official issues
  and could add references to them.
- Never rebase `main`. Merge pull requests with a merge commit, never squash.
- One branch per fix or feature. Add it to the table above.

## How an update happens

1. `fork-sync` checks daily for a new official release and opens a pull request,
   or an issue when there are conflicts.
2. `fork-check` runs the typecheck, lint, tests and server build.
3. Merging the pull request makes `fork-image` publish
   `ghcr.io/eccentricbot/actual-server`.
4. `deploy/update-actual.sh` backs up the data, starts the new image and rolls
   back if it does not become healthy.

GitHub pauses the daily check after 60 days without activity in the repository.
Turn it back on in the Actions tab.

## Installing on the server

```bash
sudo mkdir -p /opt/actual-custom
sudo install -m 644 deploy/docker-compose.yml /opt/actual-custom/
sudo install -m 755 deploy/update-actual.sh /opt/actual-custom/
# Put a copy of the Actual data folder at /opt/actual-custom/data, then:
sudo /opt/actual-custom/update-actual.sh
```

It listens on port 5007. Set `ACTUAL_PORT_ON_HOST` in `/opt/actual-custom/.env`
to change that. Server settings passed as environment variables, such as
`ACTUAL_HTTPS_KEY`, go in `/opt/actual-custom/actual.env`.

To update every night at 4 am:

```bash
sudo install -m 644 deploy/actual-custom-update.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now actual-custom-update.timer
```
