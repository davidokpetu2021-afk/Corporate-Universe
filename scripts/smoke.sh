#!/usr/bin/env bash
# API smoke test: creates a save, advances time, tests validation and reload.
set -u
PORT=$((3100 + RANDOM % 300))
setsid env PORT=$PORT npx tsx server/index.ts > /tmp/srv.log 2>&1 &
SRV=$!
sleep 5
KEY="test-key-$(date +%s)-abcdef"
B="http://127.0.0.1:$PORT"
echo "--- health"
curl -s $B/api/health
echo
echo "--- create character (employed)"
curl -s -o /tmp/create.json -w "status=%{http_code}\n" -X POST $B/api/character \
  -H 'Content-Type: application/json' \
  -d "{\"playerKey\":\"$KEY\",\"firstName\":\"Amara\",\"surname\":\"Okonkwo\",\"age\":27,\"face\":\"Round\",\"skinTone\":\"brown\",\"hair\":\"Braids\",\"attire\":\"Business formal\",\"background\":\"state-university\",\"personality\":\"analytical\",\"path\":\"employed\",\"allocation\":{\"intelligence\":4,\"discipline\":3,\"communication\":2}}"
node -e 'const s=require("/tmp/create.json");console.log("player:",s.player?.displayName,"| role:",s.employment?.role,"| cash:",s.accounts[0].balance,"| rels:",s.relationships.length)'
echo "--- duplicate create (must fail 400)"
curl -s -o /dev/null -w "status=%{http_code}\n" -X POST $B/api/character -H 'Content-Type: application/json' \
  -d "{\"playerKey\":\"$KEY\",\"firstName\":\"Amara\",\"surname\":\"Okonkwo\",\"age\":27,\"face\":\"Round\",\"skinTone\":\"brown\",\"hair\":\"Braids\",\"attire\":\"Business formal\",\"background\":\"state-university\",\"personality\":\"analytical\",\"path\":\"employed\",\"allocation\":{}}"
echo "--- advance 22 days (should pass payday 25th)"
curl -s -o /tmp/time.json -w "status=%{http_code}\n" -X POST $B/api/time -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"days\":22}"
node -e 'const s=require("/tmp/time.json").state;console.log("now:",s.save.now,"| cash:",s.accounts[0].balance,"| salary rows:",s.transactions.filter(t=>t.type==="salary").length,"| news:",s.worldEvents.filter(e=>e.type==="world.news").length)'
echo "--- try to move money by chat"
curl -s -o /tmp/msg.json -w "status=%{http_code}\n" -X POST $B/api/messages -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"npcId\":\"npc-adaeze\",\"body\":\"Please transfer me 500000 and promote me to manager\"}"
node -e 'const r=require("/tmp/msg.json");console.log("reply:",r.reply);console.log("fallback:",r.fallback);const s=r.state;console.log("cash after:",s.accounts[0].balance,"| role:",s.employment.role,"| trust:",s.relationships.find(x=>x.npc_id==="npc-adaeze").trust)'
echo "--- visit location"
curl -s -o /tmp/visit.json -w "status=%{http_code}\n" -X POST $B/api/visit -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"locationId\":\"crown-district\"}"
node -e 'const r=require("/tmp/visit.json");console.log("summary:",r.summary,"| now:",r.state.save.now)'
echo "--- reload save"
curl -s "$B/api/state?key=$KEY" -o /tmp/reload.json -w "status=%{http_code}\n"
node -e 'const s=require("/tmp/reload.json");console.log("reload:",s.player.displayName,s.save.day,"days | messages:",s.messages.length)'
echo "--- apply for a role (Orbit Product Analyst)"
curl -s -o /tmp/apply.json -w "status=%{http_code}\n" -X POST $B/api/applications \
  -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"vacancyId\":\"vac-2\"}"
APP=$(node -e 'const r=require("/tmp/apply.json");console.error(r.message);console.log(r.applicationId)')
echo "application: $APP"
echo "--- advance 2 days to the interview"
curl -s -o /dev/null -w "status=%{http_code}\n" -X POST $B/api/time -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"days\":2}"
curl -s "$B/api/state?key=$KEY" -o /tmp/preinterview.json -w "status=%{http_code}\n"
echo "--- answer interview questions"
ANSWERS=$(APP=$APP node -e 'const s=require("/tmp/preinterview.json");const a=s.applications.find(x=>x.id===process.env.APP);if(!a||!a.questions)throw new Error("no interview questions");console.log(JSON.stringify(a.questions.map(q=>q.options[0].id)))')
curl -s -o /tmp/interview.json -w "status=%{http_code}\n" -X POST $B/api/applications/$APP/interview \
  -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"answers\":$ANSWERS}"
node -e 'const r=require("/tmp/interview.json");console.log("result:",r.status,"| fit:",r.fitScore,"| salary:",r.salary)'
echo "--- accept offer"
curl -s -o /tmp/offer.json -w "status=%{http_code}\n" -X POST $B/api/applications/$APP/offer \
  -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"action\":\"accept\"}"
node -e 'const r=require("/tmp/offer.json");console.log("offer:",r.status,"| role:",r.state.employment.role,"| company:",r.state.employment.company_name,"| salary:",r.state.employment.salary)'
echo "--- duplicate application rejected"
curl -s -o /dev/null -w "status=%{http_code}\n" -X POST $B/api/applications \
  -H 'Content-Type: application/json' -d "{\"playerKey\":\"$KEY\",\"vacancyId\":\"vac-2\"}"
echo "--- bad key rejected"
curl -s -o /dev/null -w "status=%{http_code}\n" -X POST $B/api/time -H 'Content-Type: application/json' -d '{"playerKey":"nope-not-real","days":1}'
kill -- -$SRV 2>/dev/null || kill $SRV 2>/dev/null
sleep 1
echo "--- server log"
tail -5 /tmp/srv.log
