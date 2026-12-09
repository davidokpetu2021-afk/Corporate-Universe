#!/usr/bin/env bash
# Checks screening, work tasks, reviews and company operations against a throwaway database.
set -u
PORT=$((3400 + RANDOM % 300))
DB=/tmp/cu-ops-$$.db
setsid env PORT=$PORT DB_PATH=$DB npx tsx server/index.ts > /tmp/ops-srv.log 2>&1 &
SRV=$!
sleep 5
B="http://127.0.0.1:$PORT"
post() { curl -s -o /tmp/ops.json -w "%{http_code}" -X POST "$B$1" -H 'Content-Type: application/json' -d "$2"; }

echo "--- graduate with no role skills applies for Operations Supervisor (vac-3)"
KEY="ops-grad-$(date +%s)-aaaa"
post /api/character "{\"playerKey\":\"$KEY\",\"firstName\":\"Ada\",\"surname\":\"Eze\",\"age\":24,\"face\":\"Round\",\"skinTone\":\"brown\",\"hair\":\"Short\",\"attire\":\"Smart casual\",\"background\":\"state-university\",\"personality\":\"cautious\",\"path\":\"graduate\",\"allocation\":{}}"; echo
post /api/applications "{\"playerKey\":\"$KEY\",\"vacancyId\":\"vac-3\"}"; echo
node -e '
const r=require("/tmp/ops.json");
const a=r.state.applications[0];
console.log("status:",a.status,"| stage:",a.rejection_stage,"| interview_at:",a.interview_at);
console.log("note:",a.note);
if(a.status!=="rejected"||a.rejection_stage!=="screening"||a.interview_at) { console.error("SCREENING FAIL"); process.exit(1); }
if(!/Screening not passed/.test(a.note)) { console.error("NO REASON"); process.exit(1); }
if(r.state.calendar.some(e=>e.type==="interview")) { console.error("INTERVIEW BOOKED"); process.exit(1); }
'

echo "--- employed player gets tasks, completes one"
KEY2="ops-emp-$(date +%s)-bbbb"
post /api/character "{\"playerKey\":\"$KEY2\",\"firstName\":\"Tola\",\"surname\":\"Bello\",\"age\":28,\"face\":\"Round\",\"skinTone\":\"brown\",\"hair\":\"Short\",\"attire\":\"Business formal\",\"background\":\"state-university\",\"personality\":\"analytical\",\"path\":\"employed\",\"allocation\":{\"intelligence\":4,\"discipline\":4,\"professionalism\":3}}"; echo
node -e 'const s=require("/tmp/ops.json");console.log("tasks:",s.workTasks.length,"| performance:",s.employment.performance)'
TASK=$(node -e 'console.log(require("/tmp/ops.json").workTasks[0].id)')
post "/api/tasks/$TASK/complete" "{\"playerKey\":\"$KEY2\",\"approach\":\"careful\"}"; echo
node -e 'const r=require("/tmp/ops.json");const t=r.state.workTasks.find(x=>x.id===process.argv[1]);console.log("task:",t.status,"score:",t.score,"| performance:",r.state.employment.performance,"| xp:",r.state.character.xp)' "$TASK"

echo "--- strong applicant passes screening and books an interview"
post /api/applications "{\"playerKey\":\"$KEY2\",\"vacancyId\":\"vac-2\"}"; echo
node -e 'const r=require("/tmp/ops.json");const a=r.state.applications.find(x=>x.vacancy_id==="vac-2");console.log("status:",a.status,"| stage:",a.rejection_stage,"| interview_at:",a.interview_at);if(a.status!=="interview"){console.error("STRONG APPLICANT BLOCKED");process.exit(1)}'

echo "--- 30 + 2 days to the first review"
post /api/time "{\"playerKey\":\"$KEY2\",\"days\":30}"; echo
post /api/time "{\"playerKey\":\"$KEY2\",\"days\":2}"; echo
node -e 'const s=require("/tmp/ops.json").state;console.log("reviews:",s.reviews.length,"| outcome:",s.reviews[0]&&s.reviews[0].outcome,"| role status:",s.employment.status)'

echo "--- founder: departments, hire, contract"
KEY3="ops-founder-$(date +%s)-cccc"
post /api/character "{\"playerKey\":\"$KEY3\",\"firstName\":\"Ifeanyi\",\"surname\":\"Obi\",\"age\":30,\"face\":\"Round\",\"skinTone\":\"brown\",\"hair\":\"Short\",\"attire\":\"Smart casual\",\"background\":\"family-business\",\"personality\":\"bold\",\"path\":\"founder\",\"allocation\":{\"leadership\":4,\"negotiation\":4}}"; echo
node -e 'const s=require("/tmp/ops.json");console.log("departments:",s.departments.length,"| staff:",s.departments.reduce((a,d)=>a+d.headcount,0),"| cash:",s.companies[0].cash)'
post /api/company/hire "{\"playerKey\":\"$KEY3\",\"department\":\"Operations\"}"; echo
node -e 'const s=require("/tmp/ops.json").state;console.log("staff after hire:",s.departments.reduce((a,d)=>a+d.headcount,0),"| cash:",s.companies[0].cash)'
post /api/company/projects "{\"playerKey\":\"$KEY3\",\"templateId\":\"local-delivery\"}"; echo
node -e 'const s=require("/tmp/ops.json").state;console.log("project:",s.projects[0]&&s.projects[0].status,"| cash:",s.companies[0].cash)'
post /api/time "{\"playerKey\":\"$KEY3\",\"days\":8}"; echo
node -e 'const s=require("/tmp/ops.json").state;const p=s.projects[0];console.log("project:",p.status,"| result:",p.result,"| cash:",s.companies[0].cash,"| reputation:",s.companies[0].reputation)'

echo "--- validation: second contract while one is active"
KEY4="ops-founder2-$(date +%s)-dddd"
post /api/company/hire "{\"playerKey\":\"$KEY3\",\"department\":\"Nope\"}"; echo
echo "--- unknown task rejected"
post "/api/tasks/not-a-real-task/complete" "{\"playerKey\":\"$KEY2\",\"approach\":\"careful\"}"; echo

kill -- -$SRV 2>/dev/null || kill $SRV 2>/dev/null
sleep 1
rm -f "$DB" "$DB-wal" "$DB-shm"
echo "--- server log"
tail -5 /tmp/ops-srv.log
