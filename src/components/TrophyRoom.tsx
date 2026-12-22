import { useEffect, useState, type ReactNode } from 'react';
import { beep, say } from '../audio';
import { L, type Line } from '../lines';
import type { Progress } from '../engine/session';
import { TROPHY_COUNT } from '../engine/road';
import { OPPONENTS } from '../battle/dinoBattle';
import { NINJA_BOSSES } from '../battle/ninjaBosses';
import { FOSSILS } from '../battle/dig';
import { Bip, load3d } from './Bip';
import { Baby } from './Babies';
import { Fossil } from './Fossils';
import { stickerById } from './Stickers';
import { FlatPortrait, Postcard } from './Unlocks';
import { collections, cups, dinoTiles, ninjaTiles, placeTiles, type Cup, type Tile } from './roomTiles';

type Kind = (typeof OPPONENTS)[number]['kind'];
type Pics = Partial<Record<Kind, string>>;

/** Each character drawn from its real model, once. Bip waits for `ready`: the one renderer shows a single 3D view at a time. */
function usePortraits(): { pics: Pics; ready: boolean } {
  const [state, setState] = useState<{ pics: Pics; ready: boolean }>({ pics: {}, ready: false });
  useEffect(() => {
    let live = true;
    load3d()
      .then((v) => {
        const pics: Pics = {};
        if (v.webglOk()) for (const o of OPPONENTS) pics[o.kind] = v.portrait(o.kind, 256) ?? undefined;
        if (live) setState({ pics, ready: true });
      })
      .catch(() => live && setState({ pics: {}, ready: true }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

const tellLine = (t: Tile): Line => {
  switch (t.tell) {
    case 'beaten':
      return L.roomBeaten(t.name);
    case 'waiting':
      return L.roomWaiting(t.name);
    case 'place':
      return L.roomPlace(t.name);
    case 'secretWins':
      return L.roomSecretWins();
    default:
      return L.roomSecretTrophy();
  }
};

/** A locked picture is the same picture drawn black, so a child sees the shape of what is coming. */
function Shape({ open, children }: { open: boolean; children: ReactNode }) {
  return <span className={`room-art ${open ? '' : 'dark'}`}>{children}</span>;
}

function Portrait({ id, pics }: { id: string; pics: Pics }) {
  const kind = OPPONENTS.find((o) => o.id === id)?.kind;
  return kind && pics[kind] ? <img className="unlock-art" src={pics[kind]} alt="" /> : <FlatPortrait id={id} />;
}

const StickerArt = ({ id }: { id: string }) => <span className="room-sticker-art">{stickerById(id)?.art}</span>;

function TileButton({ tile, art, onTell }: { tile: Tile; art: ReactNode; onTell: (l: Line) => void }) {
  return (
    <button
      className={`room-tile ${tile.open ? 'open' : 'locked'}`}
      aria-label={tile.open ? `${tile.name}, beaten ${tile.beaten}` : `Locked, ${tile.need}`}
      onClick={() => {
        beep.tap();
        onTell(tellLine(tile));
      }}
    >
      <Shape open={tile.open}>{art}</Shape>
      <span className="room-name">{tile.open ? tile.name : '?'}</span>
      <span className="room-sub">{tile.open ? (tile.beaten ? `Beaten ${tile.beaten}×` : 'New!') : tile.need}</span>
      {tile.sticker && (
        <span className="room-won" aria-label="Sticker won">
          <StickerArt id={tile.sticker} />
        </span>
      )}
    </button>
  );
}

function CupButton({ cup, pics, onTell }: { cup: Cup; pics: Pics; onTell: (l: Line) => void }) {
  const u = cup.unlock;
  return (
    <button
      className={`room-cup ${cup.earned ? 'earned' : 'waiting'}`}
      aria-label={cup.earned ? `Trophy ${cup.n}` : `Trophy ${cup.n}, not yet`}
      onClick={() => {
        beep.tap();
        onTell(cup.earned ? (cup.n === TROPHY_COUNT ? L.trophyAll() : L.trophy(cup.n)) : L.roomCupWaiting());
      }}
    >
      <Shape open={u?.open ?? true}>
        {u ? u.kind === 'place' ? <Postcard id={u.id} /> : <Portrait id={u.id} pics={pics} /> : <span className="room-blank" />}
      </Shape>
      <svg className="room-cupicon" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M30 14 H90 V48 Q90 76 60 80 Q30 76 30 48 Z" fill={cup.earned ? '#ffc83d' : '#d9d3c4'} stroke="#2b2b3a" strokeWidth="4" strokeLinejoin="round" />
        <path d="M30 24 H14 Q12 50 36 56 M90 24 H106 Q108 50 84 56" fill="none" stroke="#2b2b3a" strokeWidth="4" strokeLinecap="round" />
        <rect x="54" y="80" width="12" height="16" fill={cup.earned ? '#e0a21a' : '#c4bda9'} stroke="#2b2b3a" strokeWidth="4" />
        <rect x="34" y="96" width="52" height="14" rx="4" fill={cup.earned ? '#ffc83d' : '#d9d3c4'} stroke="#2b2b3a" strokeWidth="4" />
      </svg>
      <span className="room-name">{cup.n}</span>
      <span className="room-sub">{cup.toGo !== null ? `${cup.toGo} to go` : cup.mark}</span>
    </button>
  );
}

/**
 * The trophy room: Bip and his speech bubble, then shelves for the reading road, Dino Battle, Ninja Bip, places and
 * collections. What is not found yet is a dark shape with what it needs. A tap has Bip say that tile's line.
 */
export function TrophyRoom({ progress, onNursery, onMuseum }: { progress: Progress; onNursery: () => void; onMuseum: () => void }) {
  const { pics, ready } = usePortraits();
  const [bubble, setBubble] = useState<Line>(L.room());
  const tell = (l: Line) => {
    setBubble(l);
    say(l);
  };
  useEffect(() => {
    say(L.room());
  }, []);
  const col = collections(progress);
  return (
    <main className="trophy-room">
      <div className="room-top">
        <div className="room-bip">{ready && <Bip mood="happy" size={150} />}</div>
        <p className="room-bubble" role="status">
          {bubble.text}
        </p>
      </div>

      <section className="room-shelf" aria-label="Reading road">
        <h2>Reading road</h2>
        <div className="room-tiles">
          {cups(progress).map((c) => (
            <CupButton key={c.n} cup={c} pics={pics} onTell={tell} />
          ))}
        </div>
      </section>

      <section className="room-shelf" aria-label="Dino Battle">
        <h2>Dino Battle</h2>
        <div className="room-tiles">
          {dinoTiles(progress).map((t) => (
            <TileButton key={t.id} tile={t} art={<Portrait id={t.id} pics={pics} />} onTell={tell} />
          ))}
        </div>
      </section>

      <section className="room-shelf" aria-label="Ninja Bip">
        <h2>Ninja Bip</h2>
        <div className="room-tiles">
          {ninjaTiles(progress).map((t) => (
            <TileButton key={t.id} tile={{ ...t, sticker: null }} art={<StickerArt id={NINJA_BOSSES.find((b) => b.id === t.id)!.sticker} />} onTell={tell} />
          ))}
        </div>
      </section>

      <section className="room-shelf" aria-label="Places">
        <h2>Places</h2>
        <div className="room-tiles">
          {placeTiles(progress).map((t) => (
            <TileButton key={t.id} tile={t} art={<Postcard id={t.id} />} onTell={tell} />
          ))}
        </div>
      </section>

      <section className="room-shelf" aria-label="Collections">
        <h2>Collections</h2>
        <div className="room-tiles">
          <button className="room-tile open" aria-label="My babies" onClick={() => { beep.tap(); onNursery(); }}>
            <Shape open>
              <Baby id="trex-teal" size={64} shell />
            </Shape>
            <span className="room-name">My babies</span>
            <span className="room-sub">
              {col.babies.found} of {col.babies.of}
            </span>
          </button>
          <button className="room-tile open" aria-label="Museum" onClick={() => { beep.tap(); onMuseum(); }}>
            <Shape open>
              <span className="room-fossil">
                <Fossil id={FOSSILS[0].id} form="bone" label="" />
              </span>
            </Shape>
            <span className="room-name">Museum</span>
            <span className="room-sub">
              {col.fossils.found} of {col.fossils.of}
            </span>
          </button>
          {col.treasures.map((t) => (
            <button
              key={t.id}
              className={`room-tile ${t.found ? 'open' : 'locked'}`}
              aria-label={t.found ? `Treasure: ${t.name}` : 'Treasure not found yet'}
              onClick={() => {
                beep.tap();
                tell(t.found ? L.treasure(t.name) : L.roomTreasureHiding());
              }}
            >
              <Shape open={t.found}>
                <StickerArt id={t.id} />
              </Shape>
              <span className="room-name">{t.found ? t.name : '?'}</span>
              <span className="room-sub">{t.found ? 'Volcano treasure' : 'Volcano run'}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
