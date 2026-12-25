import { useEffect, useState } from "react";
import {
  MeshNameInput,
  QRExchange,
  makeScanPayload,
  useEphemeralKey,
  useStorageNamespace,
  type MeshConfig,
  type YRoom,
} from "@baditaflorin/mesh-common";

type Props = { room: YRoom | null; config: MeshConfig };

/** `key` is the public half of the key this phone made when it opened the page. */
type Profile = { name: string; about: string; lookingFor: string; key: string };

const KEY = (k: string) => `bd:${k}`;
/** Where the answer of one phone about another is kept. Everybody sees this, nobody else the answer. */
const slot = (from: string, to: string) => `${from}>${to}`;
/** What is locked in. It names the pair, so an answer copied to another place does not count there. */
const answer = (from: string, to: string, like: boolean) => `${slot(from, to)}:${like ? 1 : 0}`;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Feature({ room, config }: Props) {
  if (!room) {
    return (
      <div className="viral-screen">
        <h1>blind date</h1>
        <p className="viral-status">Connecting…</p>
      </div>
    );
  }
  return <Body room={room} config={config} />;
}

function Body({ room, config }: { room: YRoom; config: MeshConfig }) {
  const ns = useStorageNamespace(config.storagePrefix);
  const [name, setName] = useState(() => ns.get<string>(KEY("name")) ?? "");
  const [about, setAbout] = useState(() => ns.get<string>(KEY("about")) ?? "");
  const [lookingFor, setLookingFor] = useState(() => ns.get<string>(KEY("lookingFor")) ?? "");
  const [revealMutual, setRevealMutual] = useState(false);
  const [myVotes, setMyVotes] = useState<Record<string, boolean>>({});
  const [, rerender] = useState(0);
  const lock = useEphemeralKey();

  useEffect(() => {
    ns.set(KEY("name"), name);
  }, [name, ns]);
  useEffect(() => {
    ns.set(KEY("about"), about);
  }, [about, ns]);
  useEffect(() => {
    ns.set(KEY("lookingFor"), lookingFor);
  }, [lookingFor, ns]);

  useEffect(() => {
    const ps = room.doc.getMap<Profile>("profiles");
    const vs = room.doc.getMap<string>("lockedVotes");
    const cb = () => rerender((n) => n + 1);
    ps.observe(cb);
    vs.observe(cb);
    return () => {
      ps.unobserve(cb);
      vs.unobserve(cb);
    };
  }, [room]);

  const profiles = room.doc.getMap<Profile>("profiles");
  const votes = room.doc.getMap<string>("lockedVotes");

  useEffect(() => {
    if (name.trim())
      profiles.set(room.peerId, { name: name.trim(), about, lookingFor, key: lock.pubkey });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, about, lookingFor, room.peerId, lock]);

  const profileList: Array<Profile & { peerId: string }> = [];
  profiles.forEach((p, k) => {
    if (k !== room.peerId && p.key) profileList.push({ ...p, peerId: k });
  });

  const vote = (to: Profile & { peerId: string }, like: boolean) => {
    // Only my phone and theirs can make the key that opens this. A like and a pass look the same.
    const locked = lock.seal(to.key, answer(room.peerId, to.peerId, like));
    votes.set(slot(room.peerId, to.peerId), locked);
    setMyVotes((v) => ({ ...v, [to.peerId]: like }));
  };

  const theyLikeMe = (p: Profile & { peerId: string }) => {
    const locked = votes.get(slot(p.peerId, room.peerId));
    return !!locked && lock.openText(p.key, locked) === answer(p.peerId, room.peerId, true);
  };

  // An answer for me is opened only when I said yes too.
  const mutualMatches = revealMutual
    ? profileList.filter((p) => myVotes[p.peerId] && theyLikeMe(p))
    : [];

  const myPayload = makeScanPayload(room.roomId, room.peerId, name.trim() || "anon");

  return (
    <div className="viral-screen">
      <header>
        <h1>blind date</h1>
        <p className="viral-status">
          {count(profiles.size, "profile")} · {count(votes.size, "vote")} ·{" "}
          {revealMutual
            ? count(mutualMatches.length, "mutual match", "mutual matches")
            : "vote anyone"}
        </p>
      </header>

      <section>
        <h2 className="viral-section-title">your profile</h2>
        <MeshNameInput
          className="viral-name"
          value={name}
          onChange={setName}
          placeholder="your name"
          maxLength={48}
        />
        <textarea
          className="bd-area"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="about you (one or two sentences)"
          rows={2}
        />
        <textarea
          className="bd-area"
          value={lookingFor}
          onChange={(e) => setLookingFor(e.target.value)}
          placeholder="what you're looking for"
          rows={2}
        />
      </section>

      <QRExchange
        myPayload={myPayload}
        showLabel="your QR — meet someone face to face"
        scanLabel="scan after chatting"
        onScan={() => {
          /* presence only; voting is done in the list below */
        }}
      />

      <section>
        <h2 className="viral-section-title">profiles in the room</h2>
        <p className="bd-note">
          An answer is locked: only your phone and the phone of the person it is for can open it.
          The others see that you answered, not what. The app shows a like only when it is mutual,
          but somebody who changes the app on their own phone could find out that you liked them.
        </p>
        {profileList.length === 0 ? (
          <p className="viral-empty">nobody else yet</p>
        ) : (
          <ul className="bd-list">
            {profileList.map((p) => {
              const mv = myVotes[p.peerId];
              const isMatch = mutualMatches.includes(p);
              return (
                <li key={p.peerId} className="viral-card">
                  <strong>{p.name}</strong>
                  {p.about && <p className="bd-about">{p.about}</p>}
                  {p.lookingFor && <p className="bd-looking">looking for: {p.lookingFor}</p>}
                  <div className="bd-vote-row">
                    <button
                      type="button"
                      className={mv === true ? "viral-primary" : "viral-ghost"}
                      onClick={() => vote(p, true)}
                    >
                      ❤️ like
                    </button>
                    <button
                      type="button"
                      className={mv === false ? "viral-primary" : "viral-ghost"}
                      onClick={() => vote(p, false)}
                    >
                      🤷 pass
                    </button>
                    {isMatch && <span className="bd-match">💞 mutual!</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <button type="button" className="viral-primary" onClick={() => setRevealMutual((r) => !r)}>
        {revealMutual ? "🙈 hide matches" : "✨ reveal mutual matches"}
      </button>

      {revealMutual && mutualMatches.length > 0 && (
        <div className="bd-banner">
          🎉 you have {count(mutualMatches.length, "mutual match", "mutual matches")}!
        </div>
      )}
    </div>
  );
}
