import { generateKeyPairSync, type JsonWebKey } from "node:crypto"
import type { Pool, PoolClient } from "pg"
import type { Ball } from "../domain/cricket.ts"

export async function identity(db:Pool): Promise<JsonWebKey> {
  const existing = await db.query("SELECT private_key FROM push_identity")
  if (!existing.rowCount) {
    const key = generateKeyPairSync("ec",{namedCurve:"prime256v1"}).privateKey.export({format:"jwk"})
    await db.query("INSERT INTO push_identity(private_key) VALUES ($1) ON CONFLICT DO NOTHING",[key])
    return (await db.query("SELECT private_key FROM push_identity")).rows[0].private_key
  }
  return existing.rows[0].private_key
}

export async function subscribe(db:Pool,id:string,endpoint:string) {
  await db.query("INSERT INTO push_subscriptions(match_id,endpoint) VALUES ($1,$2) ON CONFLICT DO NOTHING",[id,endpoint])
}

export async function unsubscribe(db:Pool,id:string,endpoint:string) {
  await db.query("DELETE FROM push_subscriptions WHERE match_id=$1 AND endpoint=$2",[id,endpoint])
}

export async function queueWicket(client:PoolClient,id:string,seq:number) {
  await client.query(`INSERT INTO wicket_alerts(subscription_id,seq)
    SELECT id,$2 FROM push_subscriptions WHERE match_id=$1`,[id,seq])
}

type Alert = {subscription_id:string;seq:string;attempts:number;endpoint:string}
export async function claimAlerts(db:Pool) {
  await db.query("DELETE FROM wicket_alerts WHERE expires_at<=now()")
  const {rows}=await db.query<Alert>(`WITH batch AS (
    SELECT subscription_id,seq FROM wicket_alerts WHERE due_at<=now() AND attempts<3
    ORDER BY due_at LIMIT 8 FOR UPDATE SKIP LOCKED
  ) UPDATE wicket_alerts a SET attempts=attempts+1, due_at=now()+interval '15 seconds'
    FROM batch b JOIN push_subscriptions p ON p.id=b.subscription_id
    WHERE (a.subscription_id,a.seq)=(b.subscription_id,b.seq)
    RETURNING a.subscription_id,a.seq,a.attempts,p.endpoint`)
  return rows
}

export async function settleAlert(db:Pool,alert:Alert,status:number) {
  if (status===404 || status===410) {
    await db.query("DELETE FROM push_subscriptions WHERE id=$1",[alert.subscription_id])
  } else if (status>=200 && status<500 && status!==429 && status!==408) {
    await db.query(`UPDATE wicket_alerts SET due_at=NULL WHERE subscription_id=$1 AND seq=$2 AND attempts=$3`,
      [alert.subscription_id,alert.seq,alert.attempts])
  }
}

// A push may arrive before the push service has returned its HTTP response.
export async function inbox(db:Pool,id:string,endpoint:string) {
  const {rows}=await db.query<{payload:Ball}>(`WITH delivered AS (
    DELETE FROM wicket_alerts a USING push_subscriptions p
    WHERE p.match_id=$1 AND p.endpoint=$2 AND p.id=a.subscription_id
      AND a.expires_at>now() AND a.attempts>0 RETURNING a.seq
  ) SELECT payload FROM balls JOIN delivered USING(seq) WHERE match_id=$1 ORDER BY seq`,[id,endpoint])
  return rows.map(({payload:b})=>({seq:b.seq,player:b.striker,bowler:b.bowler,runs:b.score.runs,wickets:b.score.wickets}))
}
