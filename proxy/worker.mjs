// Cloudflare Worker entry point. Set the secrets with:
//   npx wrangler secret put FTC_EVENTS_USERNAME
//   npx wrangler secret put FTC_EVENTS_TOKEN
//   npx wrangler secret put NEXUS_API_KEY   (optional)
// or let the "Deploy to GitHub Pages" workflow do it (see README.md).
import { createHandler } from './handler.mjs'
import { Room } from './remote.mjs'

let handler

export default {
  async fetch(request, env) {
    handler ??= createHandler({
      username: env.FTC_EVENTS_USERNAME,
      token: env.FTC_EVENTS_TOKEN,
      nexusKey: env.NEXUS_API_KEY,
      allowedOrigins: env.ALLOWED_ORIGINS || '*',
      // Each phone-remote room lives in its own Durable Object, so the phone
      // and the display reach the same state wherever their requests land.
      remote: env.REMOTE
        ? async (room, msg) => {
            const stub = env.REMOTE.get(env.REMOTE.idFromName(room))
            const res = await stub.fetch('https://room/', { method: 'POST', body: JSON.stringify(msg) })
            return res.json()
          }
        : undefined,
    })
    return handler(request)
  },
}

/** One phone-remote room. Kept in memory only: a room that goes idle is simply forgotten. */
export class RemoteRoom {
  constructor() {
    this.room = new Room()
  }

  async fetch(request) {
    const msg = await request.json()
    return Response.json(this.room.apply(msg, Date.now()))
  }
}
