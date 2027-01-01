import { useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, Card, Empty } from "../../../components/Bits";
import { relativeTime } from "../../../lib/format";

export function UniConnectApp() {
  const state = useGameState();
  const { createPost, toggleLike, busy } = useGame();
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const share = async () => {
    const text = draft.trim();
    if (text.length < 2 || busy) return;
    const message = await createPost(text);
    if (message) {
      setDraft("");
      setNotice(message);
    }
  };

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Post to your network</span>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={280}
          rows={2}
          placeholder="Share a win, a question or an opening…"
          aria-label="Write a post"
        />
        <div className="row between">
          <span className="small muted">{draft.length}/280</span>
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null || draft.trim().length < 2}
            onClick={() => void share()}
          >
            {busy === "post" ? "Posting…" : "Post"}
          </button>
        </div>
      </Card>

      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <div className="row between">
        <span className="section-label">Professional feed</span>
        <span className="pill">{state.posts.length} posts</span>
      </div>
      {state.posts.length === 0 ? <Empty>The feed is empty.</Empty> : null}
      {state.posts.map((post) => (
        <Card key={post.id} className={post.kind === "player" ? "accent" : ""}>
          <div className="row" style={{ gap: 10 }}>
            <Avatar name={post.author_name} npcId={post.author_npc_id ?? undefined} size="sm" role={post.author_role} />
            <div className="grow col">
              <span style={{ fontWeight: 650, fontSize: 13 }}>
                {post.author_name}
                {post.kind === "player" ? <span className="pill accent" style={{ marginLeft: 6 }}>you</span> : null}
              </span>
              <span className="small muted">{post.author_role}</span>
            </div>
            <span className="small muted">{relativeTime(post.created_at, state.save.now)}</span>
          </div>
          <p className="card-text" style={{ color: "var(--text)" }}>
            {post.body}
          </p>
          <div className="row between">
            <button
              className={`btn btn-sm ${post.liked ? "btn-accent" : "btn-ghost"}`}
              aria-pressed={Boolean(post.liked)}
              aria-label={`Love this post, ${post.likes} reactions`}
              onClick={() => void toggleLike(post.id)}
            >
              ♥ {post.likes}
            </button>
            <span className="small muted">{post.source_event_id ? "linked to a game event" : "world post"}</span>
          </div>
        </Card>
      ))}
    </div>
  );
}
