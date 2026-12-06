import type {
  StageSessionState,
  SoulStageScene,
  WorldZoneGraph,
  WorldZoneNode,
  WorldZoneConnection,
  TravelPathType,
  ZoneType,
  StageFaction,
} from '../schema/contracts';
import { gateSatisfiedBy, partyHeldItemNames, statValueFor } from './manual';
import { effectiveSkills } from './equipment';
import { canAccessFactionZone } from './factions';
export function zoneSlug(name: string): string {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9а-яё]+/gi, '_')
    .replace(/^_+|_+$/g, '') || 'zone_start';
}
export interface LocationMatchCandidate {
  name?: string | null;
  keys?: string[] | null;
}
export interface LocationMatch {
  index: number;
  score: number;
}
export function matchLocationEntry(
  entries: Array<LocationMatchCandidate | null | undefined> | undefined | null,
  text: string | undefined | null,
): LocationMatch | null {
  const t = (text || '').trim().toLowerCase();
  if (!t || !Array.isArray(entries)) return null;
  let best: LocationMatch | null = null;
  entries.forEach((entry, index) => {
    if (!entry) return;
    const name = (entry.name || '').trim().toLowerCase();
    let score = 0;
    if (name && name.length >= 2) {
      if (name === t) {
        score = 200 + name.length;
      } else if (t.includes(name) || name.includes(t)) {
        score = 100 + name.length;
      }
    }
    if (score === 0 && Array.isArray(entry.keys)) {
      for (const rawKey of entry.keys) {
        const key = (rawKey || '').trim().toLowerCase();
        if (!key || key.length < 2 || !t.includes(key)) continue;
        score = Math.max(score, 10 + key.length);
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { index, score };
    }
  });
  return best;
}
export function isConfidentLocationMatch(match: LocationMatch | null): boolean {
  return !!match && match.score >= 50;
}
export function normalizeZoneGraph(session: StageSessionState, scene?: SoulStageScene): WorldZoneGraph {
  const startLoc = (session.worldState?.location || scene?.starting_location || 'Start').trim();
  const startId = zoneSlug(startLoc);
  if (session.zoneGraph && session.zoneGraph.nodes && Object.keys(session.zoneGraph.nodes).length > 0) {
    const nodes: Record<string, WorldZoneNode> = { ...session.zoneGraph.nodes };
    let currentId = session.zoneGraph.currentZoneId;
    if (!nodes[currentId]) {
      const matchByName = Object.values(nodes).find(
        (n) => n.name.toLowerCase() === startLoc.toLowerCase() || n.id === startId,
      );
      currentId = matchByName ? matchByName.id : Object.keys(nodes)[0];
    } else if (startLoc) {
      const matchByName = Object.values(nodes).find(
        (n) => n.name.toLowerCase() === startLoc.toLowerCase() || n.id === startId,
      );
      if (matchByName && matchByName.id !== currentId) {
        currentId = matchByName.id;
      }
    }
    if (nodes[currentId]) {
      nodes[currentId] = {
        ...nodes[currentId],
        discovered: true,
        visited: true,
      };
      for (const conn of nodes[currentId].connections || []) {
        if (nodes[conn.targetZoneId] && !nodes[conn.targetZoneId].discovered) {
          nodes[conn.targetZoneId] = {
            ...nodes[conn.targetZoneId],
            discovered: true,
          };
        }
      }
    }
    if (scene?.location_map && Array.isArray(scene.location_map)) {
      let prevId = currentId;
      for (const loc of scene.location_map) {
        if (!loc?.name) continue;
        const id = (loc as any).id || zoneSlug(loc.name);
        if (!nodes[id]) {
          nodes[id] = {
            id,
            name: loc.name,
            description: loc.description || `The area known as ${loc.name}.`,
            type: (loc.type as ZoneType) || 'settlement',
            discovered: false,
            visited: false,
            connections: Array.isArray(loc.connections) ? loc.connections : [],
            bg: loc.bg,
            ambient: loc.ambient,
            threatLevel: (loc.threatLevel as any) || 'moderate',
            parentId: loc.parentId,
            tier: typeof loc.tier === 'number' ? loc.tier : undefined,
            controllingFaction: loc.controllingFaction,
            alertLevel: loc.alertLevel,
            requiresReputation: loc.requiresReputation,
          };
          if (prevId && nodes[prevId] && (!loc.connections || loc.connections.length === 0)) {
            nodes[prevId] = {
              ...nodes[prevId],
              connections: [
                ...(nodes[prevId].connections || []).filter((c) => c.targetZoneId !== id),
                { targetZoneId: id, pathType: 'road', travelTurns: 1 },
              ],
            };
            nodes[id].connections.push({ targetZoneId: prevId, pathType: 'road', travelTurns: 1 });
          }
        } else {
          if (loc.description && !nodes[id].description) nodes[id].description = loc.description;
          if (loc.bg && !nodes[id].bg) nodes[id].bg = loc.bg;
          if (loc.ambient && !nodes[id].ambient) nodes[id].ambient = loc.ambient;
          if (loc.parentId && !nodes[id].parentId) nodes[id].parentId = loc.parentId;
          if (typeof loc.tier === 'number' && nodes[id].tier === undefined) nodes[id].tier = loc.tier;
          if (loc.controllingFaction && !nodes[id].controllingFaction) nodes[id].controllingFaction = loc.controllingFaction;
          if (loc.alertLevel && !nodes[id].alertLevel) nodes[id].alertLevel = loc.alertLevel;
          if (loc.requiresReputation && !nodes[id].requiresReputation) nodes[id].requiresReputation = loc.requiresReputation;
        }
        prevId = id;
      }
    }

    return {
      currentZoneId: currentId,
      nodes,
    };
  }

  const nodes: Record<string, WorldZoneNode> = {};

  nodes[startId] = {
    id: startId,
    name: startLoc,
    description: scene?.description || 'The starting region of this adventure.',
    type: 'safe',
    discovered: true,
    visited: true,
    connections: [],
    bg: scene?.starting_bg,
    atmosphere: scene?.atmosphere,
    threatLevel: 'peaceful',
  };

  if (scene?.location_map && Array.isArray(scene.location_map)) {
    let prevId = startId;
    for (const loc of scene.location_map) {
      if (!loc?.name) continue;
      const id = (loc as any).id || zoneSlug(loc.name);
      if (id === startId) {
        if (loc.description) nodes[startId].description = loc.description;
        if (loc.bg) nodes[startId].bg = loc.bg;
        if (loc.ambient) nodes[startId].ambient = loc.ambient;
        if (loc.parentId) nodes[startId].parentId = loc.parentId;
        if (typeof loc.tier === 'number') nodes[startId].tier = loc.tier;
        if (loc.controllingFaction) nodes[startId].controllingFaction = loc.controllingFaction;
        if (loc.alertLevel) nodes[startId].alertLevel = loc.alertLevel;
        if (loc.requiresReputation) nodes[startId].requiresReputation = loc.requiresReputation;
        if (Array.isArray(loc.connections) && loc.connections.length > 0) {
          nodes[startId].connections = loc.connections;
        }
        if (Array.isArray((loc as any).connectedZoneIds) && (loc as any).connectedZoneIds.length > 0) {
          for (const rawNeighbor of (loc as any).connectedZoneIds) {
            const neighborId = zoneSlug(rawNeighbor);
            if (neighborId && neighborId !== startId) {
              if (!nodes[startId].connections.some((c) => c.targetZoneId === neighborId)) {
                nodes[startId].connections.push({ targetZoneId: neighborId, pathType: 'road', travelTurns: 1 });
              }
            }
          }
        }
        continue;
      }

      nodes[id] = {
        id,
        name: loc.name,
        description: loc.description || `The area known as ${loc.name}.`,
        type: (loc.type as ZoneType) || 'settlement',
        discovered: false,
        visited: false,
        connections: Array.isArray(loc.connections) ? loc.connections : [],
        bg: loc.bg,
        ambient: loc.ambient,
        threatLevel: (loc.threatLevel as any) || 'moderate',
        parentId: loc.parentId,
        tier: typeof loc.tier === 'number' ? loc.tier : undefined,
        controllingFaction: loc.controllingFaction,
        alertLevel: loc.alertLevel,
        requiresReputation: loc.requiresReputation,
      };

      if (Array.isArray((loc as any).connectedZoneIds) && (loc as any).connectedZoneIds.length > 0) {
        for (const rawNeighbor of (loc as any).connectedZoneIds) {
          const neighborId = zoneSlug(rawNeighbor);
          if (neighborId && neighborId !== id) {
            if (!nodes[id].connections.some((c) => c.targetZoneId === neighborId)) {
              nodes[id].connections.push({ targetZoneId: neighborId, pathType: 'road', travelTurns: 1 });
            }
          }
        }
      } else if (prevId && nodes[prevId] && (!loc.connections || loc.connections.length === 0)) {
        nodes[prevId] = {
          ...nodes[prevId],
          connections: [
            ...(nodes[prevId].connections || []).filter((c) => c.targetZoneId !== id),
            { targetZoneId: id, pathType: 'road', travelTurns: 1 },
          ],
        };
        nodes[id].connections.push({ targetZoneId: prevId, pathType: 'road', travelTurns: 1 });
      }
      prevId = id;
    }
  }


  for (const [nodeId, node] of Object.entries(nodes)) {
    for (const conn of node.connections || []) {
      const target = nodes[conn.targetZoneId];
      if (target && !target.connections.some((c) => c.targetZoneId === nodeId)) {
        target.connections.push({ targetZoneId: nodeId, pathType: conn.pathType || 'road', travelTurns: conn.travelTurns || 1 });
      }
    }
  }

  for (const conn of nodes[startId].connections || []) {
    if (nodes[conn.targetZoneId]) {
      nodes[conn.targetZoneId].discovered = true;
    }
  }

  return {
    currentZoneId: startId,
    nodes,
  };
}

function extractGraphNodes(source: any): { currentZoneId: string; nodes: Record<string, WorldZoneNode> } {
  if (!source) return { currentZoneId: '', nodes: {} };
  if (source.zoneGraph && source.zoneGraph.nodes) {
    return {
      currentZoneId: source.zoneGraph.currentZoneId || '',
      nodes: source.zoneGraph.nodes,
    };
  }
  if (source.nodes) {
    if (Array.isArray(source.nodes)) {
      const map: Record<string, WorldZoneNode> = {};
      for (const n of source.nodes) {
        if (n?.id) {
          map[n.id] = {
            ...n,
            connections: n.connections || n.exits || [],
          };
        }
      }
      return { currentZoneId: source.currentZoneId || source.nodes[0]?.id || '', nodes: map };
    }
    if (typeof source.nodes === 'object') {
      return { currentZoneId: source.currentZoneId || '', nodes: source.nodes };
    }
  }
  if (Array.isArray(source)) {
    const map: Record<string, WorldZoneNode> = {};
    for (const n of source) {
      if (n?.id) {
        map[n.id] = {
          ...n,
          connections: n.connections || n.exits || [],
        };
      }
    }
    return { currentZoneId: source[0]?.id || '', nodes: map };
  }
  return { currentZoneId: '', nodes: {} };
}

export function currentZoneNode(session: StageSessionState, scene?: SoulStageScene): WorldZoneNode | null {
  const graph = normalizeZoneGraph(session, scene);
  return graph.nodes[graph.currentZoneId] || null;
}

export function getZoneBreadcrumbs(sessionOrGraph: StageSessionState | WorldZoneGraph | any, zoneId?: string): WorldZoneNode[] {
  const { currentZoneId, nodes } = extractGraphNodes(sessionOrGraph);
  if (!nodes || Object.keys(nodes).length === 0) return [];
  const targetId = zoneId || currentZoneId;
  const crumbs: WorldZoneNode[] = [];
  const visited = new Set<string>();

  let curr = nodes[targetId];
  while (curr && !visited.has(curr.id)) {
    crumbs.unshift(curr);
    visited.add(curr.id);
    if (!curr.parentId || !nodes[curr.parentId]) break;
    curr = nodes[curr.parentId];
  }

  return crumbs;
}

export function getSubzones(sessionOrGraph: StageSessionState | WorldZoneGraph | any, parentZoneId: string): WorldZoneNode[] {
  const { nodes } = extractGraphNodes(sessionOrGraph);
  if (!nodes || !parentZoneId) return [];
  return Object.values(nodes).filter((n) => n.parentId === parentZoneId);
}

export function getZonesByFaction(sessionOrGraph: StageSessionState | WorldZoneGraph | any, factionId: string): WorldZoneNode[] {
  const { nodes } = extractGraphNodes(sessionOrGraph);
  if (!nodes || !factionId) return [];
  return Object.values(nodes).filter(
    (n) => n.controllingFaction?.toLowerCase() === factionId.toLowerCase(),
  );
}

export function canTraverseConnection(
  session: StageSessionState,
  conn: WorldZoneConnection,
  ruleset?: string,
): { ok: boolean; reason?: string } {
  if (conn.requiresItem) {
    const held = partyHeldItemNames(session);
    if (gateSatisfiedBy(held, conn.requiresItem) !== true) {
      return { ok: false, reason: `Requires "${conn.requiresItem}"` };
    }
  }

  if (conn.requiresSkill) {
    const skills = effectiveSkills(session.playerSkills || {}, session.playerInventory);
    const val = statValueFor(skills, conn.requiresSkill.stat, ruleset as any);
    if (val < conn.requiresSkill.min) {
      return { ok: false, reason: `Requires ${conn.requiresSkill.stat} >= ${conn.requiresSkill.min}` };
    }
  }

  return { ok: true };
}

export function getVisibleExits(
  session: StageSessionState,
  scene?: SoulStageScene,
): Array<{
  targetNode: WorldZoneNode;
  connection: WorldZoneConnection;
  canTravel: boolean;
  lockedReason?: string;
}> {
  const graph = normalizeZoneGraph(session, scene);
  const cur = graph.nodes[graph.currentZoneId] || null;
  if (!cur) return [];

  const out: Array<{
    targetNode: WorldZoneNode;
    connection: WorldZoneConnection;
    canTravel: boolean;
    lockedReason?: string;
  }> = [];

  for (const conn of cur.connections || []) {
    const target = graph.nodes[conn.targetZoneId];
    if (!target) continue;
    if (conn.hidden && !target.discovered) continue;

    const check = canTraverseConnection(session, conn, scene?.ruleset);
    const factionCheck = canAccessFactionZone(session, target);

    const canTravel = check.ok && factionCheck.allowed;
    const lockedReason = !check.ok ? check.reason : !factionCheck.allowed ? factionCheck.reason : undefined;

    out.push({
      targetNode: target,
      connection: conn,
      canTravel,
      lockedReason,
    });
  }

  return out;
}

export function canTravelTo(
  sessionOrGraph: StageSessionState | WorldZoneGraph | any,
  targetZoneId: string,
  sceneOrContext?: SoulStageScene | { factions?: StageFaction[] } | any,
): { ok: boolean; canTravel: boolean; reason?: string; travelTurns: number; connection?: WorldZoneConnection } {
  let graph: WorldZoneGraph;
  let factions: StageFaction[] = [];

  if (sessionOrGraph?.zoneGraph?.nodes) {
    graph = normalizeZoneGraph(sessionOrGraph, sceneOrContext);
    factions = sessionOrGraph.factions || [];
  } else if (sessionOrGraph?.nodes) {
    const extracted = extractGraphNodes(sessionOrGraph);
    graph = {
      currentZoneId: sessionOrGraph.currentZoneId || extracted.currentZoneId,
      nodes: extracted.nodes,
    };
    factions = sceneOrContext?.factions || sessionOrGraph.factions || [];
  } else {
    graph = normalizeZoneGraph(sessionOrGraph as StageSessionState, sceneOrContext);
    factions = (sessionOrGraph as StageSessionState)?.factions || [];
  }

  const cur = graph.nodes[graph.currentZoneId] || null;
  if (!cur) return { ok: false, canTravel: false, reason: 'No active zone', travelTurns: 0 };
  if (cur.id === targetZoneId) return { ok: false, canTravel: false, reason: 'Already in this zone', travelTurns: 0 };

  const target = graph.nodes[targetZoneId];
  if (!target) return { ok: false, canTravel: false, reason: 'Zone does not exist', travelTurns: 0 };


  const factionContext = { factions, zoneGraph: graph } as StageSessionState;
  const factionCheck = canAccessFactionZone(factionContext, target);
  if (!factionCheck.allowed) {
    return { ok: false, canTravel: false, reason: factionCheck.reason, travelTurns: 0 };
  }

  const conns = cur.connections || (cur as any).exits || [];
  const conn = conns.find((c: any) => c.targetZoneId === targetZoneId);
  if (!conn) {
    if (cur.type === 'safe' && target.type === 'safe' && target.visited) {
      return { ok: true, canTravel: true, travelTurns: 1 };
    }
    return { ok: false, canTravel: false, reason: 'No direct path connecting to this zone', travelTurns: 0 };
  }
  if (conn.hidden && !target.discovered) {
    return { ok: false, canTravel: false, reason: 'No direct path connecting to this zone', travelTurns: 0 };
  }

  if (sessionOrGraph && 'worldState' in sessionOrGraph) {
    const check = canTraverseConnection(sessionOrGraph, conn, sceneOrContext?.ruleset);
    if (!check.ok) {
      return { ok: false, canTravel: false, reason: check.reason, travelTurns: conn.travelTurns ?? 1, connection: conn };
    }
  }

  return { ok: true, canTravel: true, travelTurns: conn.travelTurns ?? 1, connection: conn };
}

export function travelToZone(
  session: StageSessionState,
  targetZoneId: string,
  scene?: SoulStageScene,
): {
  origin: WorldZoneNode;
  destination: WorldZoneNode;
  travelTurns: number;
  pathType: TravelPathType;
} | null {
  if (!session.zoneGraph || !session.zoneGraph.nodes) {
    session.zoneGraph = normalizeZoneGraph(session, scene);
  }

  const check = canTravelTo(session, targetZoneId, scene);
  if (!check.ok || !session.zoneGraph) return null;

  const origin = session.zoneGraph.nodes[session.zoneGraph.currentZoneId];
  const dest = session.zoneGraph.nodes[targetZoneId];
  if (!origin || !dest) return null;

  session.zoneGraph.currentZoneId = dest.id;
  session.worldState.location = dest.name;
  if (dest.atmosphere) session.worldState.atmosphere = dest.atmosphere;
  if (dest.ambient) session.worldState.ambientTrack = dest.ambient;

  dest.visited = true;
  dest.discovered = true;
  for (const conn of dest.connections || []) {
    if (session.zoneGraph.nodes[conn.targetZoneId]) {
      session.zoneGraph.nodes[conn.targetZoneId].discovered = true;
    }
  }

  const travelTurns = Math.max(1, check.travelTurns || 1);
  session.revision += 1;

  return {
    origin,
    destination: dest,
    travelTurns,
    pathType: check.connection?.pathType || 'road',
  };
}

export const MAX_ZONES = 40;

const ZONE_TYPES = new Set(['safe', 'settlement', 'wilderness', 'dungeon', 'hazardous']);






const ZONE_THREATS = new Set(['peaceful', 'moderate', 'dangerous', 'deadly']);

export function addZoneNode(
  session: StageSessionState,
  scene: SoulStageScene | undefined,
  opts: { name: string; type?: string; from?: string; bg?: string; threat?: string },
): WorldZoneNode | null {
  const name = String(opts?.name || '').trim().slice(0, 80);
  if (!name || !session) return null;
  if (!session.zoneGraph || !session.zoneGraph.nodes) {
    session.zoneGraph = normalizeZoneGraph(session, scene);
  }
  const nodes = session.zoneGraph!.nodes;
  const existing = Object.values(nodes).find(
    (n) => n && (n.name.toLowerCase() === name.toLowerCase() || n.id === zoneSlug(name)),
  );
  if (existing) return existing;
  if (Object.keys(nodes).length >= MAX_ZONES) return null;

  const type = ZONE_TYPES.has(String(opts.type || '').toLowerCase())
    ? (String(opts.type).toLowerCase() as WorldZoneNode['type'])
    : 'wilderness';
  const id = zoneSlug(name);
  const threatRaw = String(opts.threat || '').toLowerCase().trim();
  const node: WorldZoneNode = {
    id,
    name,
    description: `Uncharted land: ${name}.`,
    type,
    discovered: false,
    visited: false,
    connections: [],
    bg: opts.bg?.trim() || undefined,
    threatLevel: (ZONE_THREATS.has(threatRaw) ? threatRaw : 'moderate') as WorldZoneNode['threatLevel'],
  };
  nodes[id] = node;

  const fromName = String(opts.from || '').trim();
  const fromNode =
    (fromName && Object.values(nodes).find((n) => n && n.id !== id && (n.name.toLowerCase() === fromName.toLowerCase() || n.id === zoneSlug(fromName)))) ||
    nodes[session.zoneGraph!.currentZoneId];
  if (fromNode && fromNode.id !== id) {
    if (!fromNode.connections.some((c) => c.targetZoneId === id)) {
      fromNode.connections.push({ targetZoneId: id, pathType: 'road', travelTurns: 1 });
    }
    node.connections.push({ targetZoneId: fromNode.id, pathType: 'road', travelTurns: 1 });
  }
  session.revision += 1;
  return node;
}
