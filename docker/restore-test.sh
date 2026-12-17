#!/bin/bash
# Restore test: `dolphin restore` stops before changing anything when the archive or the backup of the current data
# fails, starts every service again when a later step fails, restores with a service already FATAL, and leaves a working
# database when killed midway; the next restore, or the next start of the container, puts back what a killed one left.
# Also: a restore runs alone (a second one is refused, a backup waits); a failed backup leaves nothing behind and
# `dolphin status` names only whole backups; backup-schedule backs up at start when the latest backup is over a day old;
# a backup from another version is refused, and `dolphin health` fails while the migrations are not the image's; the
# container does not start with a secrets file that lacks a key.
# Usage: docker/restore-test.sh [image]   (default dolphin-cloud:dev). Removes only the container and volume it created.
set -euo pipefail
IMAGE=${1:-dolphin-cloud:dev}
NAME=dolphin-restore-$$  # unique per run: parallel runs never touch each other's container or volume
MARK=/data/storage/files/restore-test/mark # stands for an uploaded file

remove() { docker rm -f -v "$NAME" >/dev/null 2>&1 || true; docker volume rm "$NAME-data" "$NAME-secrets" >/dev/null 2>&1 || true; }
trap remove EXIT
fail() { echo "FAIL: $*" >&2; docker exec "$NAME" supervisorctl status >&2 || true; exit 1; }
pass() { echo "PASS: $*"; }
in_() { docker exec "$NAME" "$@"; }
sql() { in_ psql -U postgres -d postgres -qAt -v ON_ERROR_STOP=1 -c "$1"; }
state() { sql "select string_agg(n::text, ' ' order by n) from public.restore_test"; }
mark() { in_ cat "$MARK" 2>/dev/null || echo missing; }
change() { # change <n>: one more row and a new version of the uploaded file
  sql "insert into public.restore_test values ($1)"
  in_ su dolphin -s /bin/sh -c "mkdir -p ${MARK%/*} && echo v$1 > $MARK"
}
running() { # every service restore stops is RUNNING again (supervisord takes a moment to start them)
  for _ in $(seq 1 30); do
    [ "$(in_ supervisorctl status auth rest storage caddy backup-schedule dolphin-jobs | grep -vc RUNNING)" = 0 ] && return 0
    sleep 1
  done
  return 1
}
unchanged() { # unchanged <what>: data, file, services and no work left over, as before the failed restore
  [ "$(state)" = "$STATE" ] || fail "$1: the database changed"
  [ "$(mark)" = "$MARK_NOW" ] || fail "$1: the uploaded file is $(mark), not $MARK_NOW"
  running || fail "$1: services left stopped"
  [ -z "$(in_ find /data/storage -maxdepth 1 -name '.restore.*')" ] || fail "$1: work directory left in /data/storage"
}
now() { STATE=$(state); MARK_NOW=$(mark); }
backups() { in_ dolphin backups | wc -l | tr -d ' '; }
started() { # the container is up again after a start: migrate has finished, healthy, every service running
  for _ in $(seq 1 90); do
    grep -q EXITED <<<"$(in_ supervisorctl status migrate 2>/dev/null || true)" \
      && in_ dolphin health 2>/dev/null && running && return 0
    sleep 2
  done
  fail "services not ready"
}

# 0. A secrets file that lacks a key (a first start stopped while writing it, before it was written atomically): the
#    container says which key and does not start.
docker run --rm -v "$NAME-secrets:/data" --entrypoint sh "$IMAGE" -c 'mkdir -p /data/secrets && echo POSTGRES_PASSWORD=x > /data/secrets/env'
OUT=$(docker run --rm -v "$NAME-secrets:/data" -e DOLPHIN_DOMAIN=localhost "$IMAGE" 2>&1) && fail "started with a secrets file lacking keys"
grep -q '/data/secrets/env has no JWT_SECRET' <<<"$OUT" || fail "no reason given: $OUT"
pass "a secrets file lacking a key stops the container at start, naming the key"

# LINUX_IMMUTABLE: chattr below makes /data/backups unwritable (Docker allows no mounts inside the container).
docker run -d --name "$NAME" --cap-add LINUX_IMMUTABLE --stop-timeout 120 -p 127.0.0.1::443 -v "$NAME-data:/data" -e DOLPHIN_DOMAIN=localhost "$IMAGE" >/dev/null
started
in_ test "$(in_ stat -c %a /data/secrets/env)" = 600 && in_ test ! -e /data/secrets/env.tmp || fail "secrets file mode or env.tmp left"

# Backups at start: none yet, so backup-schedule makes one; again when the latest is over a day old; not when it is new.
for _ in $(seq 1 60); do [ "$(backups)" = 1 ] && break; sleep 1; done
[ "$(backups)" = 1 ] || fail "backup-schedule made no backup at start: $(in_ dolphin backups)"
in_ sh -c 'touch -d "2 days ago" /data/backups/dolphin-*'
in_ supervisorctl restart backup-schedule >/dev/null
for _ in $(seq 1 120); do [ "$(backups)" = 2 ] && break; sleep 1; done
[ "$(backups)" = 2 ] || fail "backup-schedule did not back up at start after a day without one: $(in_ dolphin backups)"
# Two backups in one second (backup-schedule's at start and a restore's right after, on a fast machine): the second
# waits for a name of its own instead of overwriting the first, here an empty stand-in named for this second. The
# stand-in is new (noclobber): when the backup just before took this second's name, it waits for the next second.
in_ sh -c 'until f=/data/backups/dolphin-$(date +%Y%m%d-%H%M%S).tar.gz; (set -C; : > "$f") 2>/dev/null; do sleep 0.2; done
  dolphin backup >/dev/null 2>&1 || exit 2; [ -e "$f" ] && [ ! -s "$f" ]' || fail "a backup overwrote one named for the same second (or failed)"
in_ find /data/backups -maxdepth 1 -name 'dolphin-*.tar.gz' -size 0 -delete
[ "$(backups)" = 3 ] || fail "backups: $(in_ dolphin backups)"
in_ supervisorctl restart backup-schedule >/dev/null
sleep 10
[ "$(backups)" = 3 ] || fail "backup-schedule backed up at start with a backup from today: $(in_ dolphin backups)"
pass "backup-schedule backs up at start when there is no backup within a day, and only then; a backup never overwrites one of the same second"

sql "create table public.restore_test (n int)"
change 1
BACKUP=$(basename "$(in_ dolphin backup 2>/dev/null | tail -1)")
BACKED_UP=$(state)
change 2
now
BACKUPS_NOW=$(in_ dolphin backups)

# 1. The backup of the current data fails: the backup directory cannot be written (immutable, which binds root too),
#    or BACKUP_RECIPIENT is not an age key.
in_ chattr +i /data/backups
OUT=$(in_ dolphin restore "$BACKUP" 2>&1) && fail "restored while /data/backups cannot be written"
grep -q 'Backing up the current data failed' <<<"$OUT" || fail "no reason given: $OUT"
grep -q 'Backing up current data first' <<<"$OUT" && fail "printed a backup that failed: $OUT"
in_ chattr -i /data/backups
unchanged "/data/backups not writable"
OUT=$(docker exec -e BACKUP_RECIPIENT=age1notakey "$NAME" dolphin restore "$BACKUP" 2>&1) && fail "restored with a wrong BACKUP_RECIPIENT"
grep -q 'Backing up the current data failed' <<<"$OUT" || fail "no reason given: $OUT"
unchanged "wrong BACKUP_RECIPIENT"
[ "$(in_ dolphin backups)" = "$BACKUPS_NOW" ] || fail "failed backups left files: $(in_ dolphin backups)"
pass "the backup of the current data fails (directory not writable, wrong BACKUP_RECIPIENT): restore stops, nothing changes"

# 1b. A backup that fails once its archive is half written (a stand-in age, first on PATH, writes part of it and
#     fails): no .part and no work directory are left, and `dolphin status` names the latest whole backup, never a .part
#     (one a killed backup left goes at the next backup).
LATEST=$(in_ dolphin backups | sed -n 1p)
in_ touch /data/backups/dolphin-29991231-000000.tar.gz.part
grep -qx "latest backup: $LATEST" <<<"$(in_ dolphin status)" || fail "dolphin status: $(in_ dolphin status | grep 'latest backup')"
in_ sh -c 'printf "#!/bin/sh\nwhile [ \$# -gt 0 ]; do [ \"\$1\" = -o ] && o=\$2; shift; done\nhead -c 1000 > \"\$o\"\nexit 1\n" > /usr/local/sbin/age && chmod +x /usr/local/sbin/age'
TMPS=$(in_ sh -c 'ls -d /tmp/tmp.* 2>/dev/null | wc -l')
docker exec -e BACKUP_RECIPIENT=age1standin "$NAME" dolphin backup >/dev/null 2>&1 && fail "the backup passed with a failing age"
in_ rm /usr/local/sbin/age
[ -z "$(in_ find /data/backups -name '*.part')" ] || fail "a .part left: $(in_ ls -a /data/backups)"
[ "$(in_ sh -c 'ls -d /tmp/tmp.* 2>/dev/null | wc -l')" = "$TMPS" ] || fail "the backup's work directory left in /tmp"
[ "$(in_ dolphin backups | sed -n 1p)" = "$LATEST" ] && grep -qx "latest backup: $LATEST" <<<"$(in_ dolphin status)" || fail "the failed backup is listed"
pass "a backup failing midway leaves no .part or work directory; dolphin status names only whole backups"

# 2. Archives that are not whole: no storage/; a db.dump cut short, whose contents cannot be read and which is refused
#    before anything is stopped; one that pg_restore fails on past its migrations (a stand-in pg_restore, first on PATH,
#    reads the migrations and fails the restore), which fails after the services are stopped.
in_ sh -c "set -e; t=\$(mktemp -d); tar -xzf /data/backups/$BACKUP -C \$t
  tar -czf /data/backups/dolphin-nostorage.tar.gz -C \$t db.dump
  head -c 20000 \$t/db.dump > \$t/db.short && mv \$t/db.short \$t/db.dump && tar -czf /data/backups/dolphin-unreadable.tar.gz -C \$t db.dump storage
  rm -rf \$t"
OUT=$(in_ dolphin restore dolphin-nostorage.tar.gz 2>&1) && fail "restored an archive without storage/"
grep -q 'needs db.dump and storage/' <<<"$OUT" || fail "no reason given: $OUT"
unchanged "archive without storage/"
pass "an archive without storage/ is refused before anything is backed up or stopped; the uploaded files stay"
LIST=$(in_ dolphin backups)
OUT=$(in_ dolphin restore dolphin-unreadable.tar.gz 2>&1) && fail "restored an unreadable db.dump"
grep -q "db.dump cannot be read" <<<"$OUT" || fail "no reason given: $OUT"
unchanged "unreadable db.dump"
[ "$(in_ dolphin backups)" = "$LIST" ] || fail "backed up before refusing an unreadable db.dump"
pass "a db.dump whose contents cannot be read is refused before anything is backed up or stopped"
in_ sh -c 'printf "#!/bin/sh\ncase \" \$* \" in *\" --data-only \"*) exec %s \"\$@\" ;; esac\necho \"pg_restore: error: stand-in\" >&2\nexit 1\n" "$(command -v pg_restore)" > /usr/local/sbin/pg_restore && chmod +x /usr/local/sbin/pg_restore'
OUT=$(in_ dolphin restore "$BACKUP" 2>&1) && fail "restored though pg_restore failed"
in_ rm /usr/local/sbin/pg_restore
grep -q 'Backing up current data first' <<<"$OUT" && grep -q 'pg_restore: error: stand-in' <<<"$OUT" || fail "pg_restore did not fail after the backup: $OUT"
unchanged "damaged db.dump"
[ "$(sql "select count(*) from pg_database where datname like 'dolphin\_%'")" = 1 ] || fail "dolphin_old left behind"
pass "a damaged db.dump fails after the services are stopped: the database and files stay, every service runs again"

# 3. A service is FATAL when the restore starts.
in_ sh -c 'cp /usr/local/bin/dolphin-backup-schedule /tmp/schedule && printf "#!/bin/sh\nexit 1\n" > /usr/local/bin/dolphin-backup-schedule'
in_ supervisorctl restart backup-schedule >/dev/null 2>&1 || true
for _ in $(seq 1 30); do { in_ supervisorctl status backup-schedule || true; } | grep -q FATAL && break; sleep 1; done
{ in_ supervisorctl status backup-schedule || true; } | grep -q FATAL || fail "could not make backup-schedule FATAL"
in_ cp /tmp/schedule /usr/local/bin/dolphin-backup-schedule
OUT=$(in_ dolphin restore "$BACKUP" 2>&1) || fail "restore with backup-schedule FATAL: $OUT"
[ "$(state)" = "$BACKED_UP" ] && [ "$(mark)" = v1 ] || fail "restore with backup-schedule FATAL did not bring back the backup"
running || fail "services not all running after the restore"
in_ test -s "/data/backups/$(sed -n 's/.*Backing up current data first: .*\///p' <<<"$OUT")" || fail "safety backup not where it says: $OUT"
pass "with backup-schedule FATAL the restore runs, and every service runs afterwards"

# 4. Killed midway (kill -9: no trap runs) while pg_restore fills the new database: postgres is as it was. A stand-in
#    pg_restore, first on PATH, holds the restore at that step (it passes restore's reading of the migrations through)
#    and tells the test the restore's pid.
change 3
now
in_ sh -c 'printf "#!/bin/sh\ncase \" \$* \" in *\" --data-only \"*) exec %s \"\$@\" ;; esac\necho \$PPID \$\$ > /tmp/held\nexec sleep 600\n" "$(command -v pg_restore)" > /usr/local/sbin/pg_restore && chmod +x /usr/local/sbin/pg_restore'
in_ dolphin restore "$BACKUP" >/dev/null 2>&1 &
for _ in $(seq 1 60); do in_ test -s /tmp/held && break; sleep 1; done
in_ test -s /tmp/held || fail "the restore never reached pg_restore"
# Meanwhile a second restore is refused at once, and a backup waits (here until timeout stops it) without writing.
OUT=$(in_ dolphin restore "$BACKUP" 2>&1) && fail "a second restore ran alongside the first"
grep -q 'Another restore is running' <<<"$OUT" || fail "no reason given: $OUT"
LIST=$(in_ dolphin backups)
if in_ timeout 5 dolphin backup >/dev/null 2>&1; then fail "a backup ran alongside the restore"; fi
[ "$(in_ dolphin backups)" = "$LIST" ] && [ -z "$(in_ find /data/backups -name '*.part')" ] || fail "the waiting backup wrote: $(in_ ls -a /data/backups)"
pass "while a restore runs, a second restore is refused and a backup waits"
in_ sh -c 'kill -9 $(cat /tmp/held) && rm /usr/local/sbin/pg_restore /tmp/held' || fail "could not kill the restore"
wait || true
[ "$(state)" = "$STATE" ] && [ "$(mark)" = "$MARK_NOW" ] || fail "killed restore changed the data"
sql 'select count(*) from public.accounts' >/dev/null || fail "postgres unusable after the kill"
[ "$(sql "select count(*) from pg_database where datname = 'dolphin_restore'")" = 1 ] || fail "killed before pg_restore"
pass "killed during pg_restore: postgres and the files are as they were"

# 5. Killed while swapping the files in: the next restore puts the current ones back before anything else. The work
#    directory the kill left is made to look like it (the swap itself takes milliseconds).
W=$(in_ sh -c 'ls -d /data/storage/.restore.*' | head -1)
[ -n "$W" ] && [ "$(sql "select count(*) from pg_database where datname = 'dolphin_restore'")" = 1 ] || fail "the kill left no work"
in_ sh -c "mkdir -p $W/old && mv /data/storage/files $W/old/ && echo in > $W/phase && mkdir -p /data/storage/files/half"
OUT=$(in_ dolphin restore dolphin-nostorage.tar.gz 2>&1) && fail "restored an archive without storage/"
grep -q "Storage's files are back" <<<"$OUT" || fail "leftover not put back: $OUT"
unchanged "leftover of a killed restore" # the services the kill left stopped run again too
in_ test ! -e /data/storage/files/half || fail "the half-swapped files stayed"
in_ dolphin restore "$BACKUP" >/dev/null 2>&1 || fail "restore after a killed one"
[ "$(state)" = "$BACKED_UP" ] && [ "$(mark)" = v1 ] || fail "restore after a killed one did not bring back the backup"
[ "$(sql "select count(*) from pg_database where datname in ('dolphin_restore', 'dolphin_old')")" = 0 ] || fail "databases left over"
running && in_ dolphin health || fail "not healthy after the restore"
pass "the next restore puts back the files a killed one had swapped out, then restores"

# 6. Killed while swapping the files in, and the container started again (stopped, out of memory, a power cut): the
#    entrypoint puts the current files back and drops the restore's database before any service starts.
change 4
now
in_ sh -c "mkdir -p /data/storage/.restore.test/old && mv /data/storage/files /data/storage/.restore.test/old/ \
  && echo in > /data/storage/.restore.test/phase && mkdir -p /data/storage/files/half"
sql 'create database dolphin_restore'
docker restart "$NAME" >/dev/null
started
grep -q 'a restore was stopped midway' <<<"$(docker logs "$NAME" 2>&1)" || fail "the entrypoint did not see the stopped restore: $(docker logs --tail 30 "$NAME" 2>&1)"
unchanged "a restore stopped midway, then the container started again"
in_ test ! -e /data/storage/files/half || fail "the half-swapped files stayed"
[ "$(sql "select count(*) from pg_database where datname in ('dolphin_restore', 'dolphin_old')")" = 0 ] || fail "databases left over"
pass "a restore stopped midway is put right when the container starts again: current files, no leftovers"

# 7. Backups from another version. An earlier one (the image has a migration it lacks) and a later one (it has a
#    migration the image does not know) are refused before anything is backed up or stopped; meanwhile `dolphin health`
#    fails and `dolphin status` says why.
FAKE=29991231000000_restore_test.sql
in_ sh -c "echo 'select 1;' > /opt/dolphin/migrations/$FAKE"
OUT=$(in_ dolphin restore "$BACKUP" 2>&1) && fail "restored a backup lacking one of the image's migrations"
grep -q 'This backup is from an earlier version' <<<"$OUT" || fail "no reason given: $OUT"
unchanged "a backup from an earlier version"
OUT=$(in_ dolphin health 2>&1) && fail "healthy while the database lacks a migration"
grep -q "missing $FAKE" <<<"$OUT" || fail "health gave no reason: $OUT"
grep -q "^migrations: not this image's: missing $FAKE" <<<"$(in_ dolphin status)" || fail "dolphin status: $(in_ dolphin status)"
in_ rm "/opt/dolphin/migrations/$FAKE"
sql "insert into public.app_migrations (name, checksum) values ('$FAKE', 'x')"
OUT=$(in_ dolphin health 2>&1) && fail "healthy while the database has a migration the image does not know"
grep -q "unknown $FAKE" <<<"$OUT" || fail "health gave no reason: $OUT"
LATER=$(basename "$(in_ dolphin backup 2>/dev/null | tail -1)")
sql "delete from public.app_migrations where name = '$FAKE'"
in_ dolphin health >/dev/null || fail "not healthy with the image's migrations"
grep -qx "migrations: as this image's" <<<"$(in_ dolphin status)" || fail "dolphin status: $(in_ dolphin status)"
now
OUT=$(in_ dolphin restore "$LATER" 2>&1) && fail "restored a backup from a later version"
grep -q 'This backup is from a later version' <<<"$OUT" || fail "no reason given: $OUT"
unchanged "a backup from a later version"
pass "backups from an earlier or a later version are refused, nothing changes; health fails while the migrations differ"
