import { newGame, newGamePlayer } from "./game";
import { generateId } from "./util";
import { t } from "./i18n";

export const TABLE_LIMIT = 10;

export type NewTableParams = {
  name: string;
  password: string;
  player: Player;
  playerLimit: number;
  bo: number;
  turnTimeout: number;
  gameType?: GameType;
  multiplier?: number;
  pokerMode?: PokerMode;
  buyIn?: number;
  smallBlind?: number;
  bigBlind?: number;
  ante?: number;
};

export type EnterTableParams = {
  table: Table;
  password: string;
  player: Player;
};

export const newTable = (params: NewTableParams): Table => {
  const now = Date.now();
  const gameType = params.gameType || "sam";
  const buyIn = params.buyIn || 1000;
  const isPoker = gameType === "poker";
  const hostGamePlayer = {
    ...newGamePlayer(params.player),
    ...(isPoker ? { stack: buyIn, buyIn, chipCount: 0 } : {}),
  };
  const table: Table = {
    id: generateId("tbl"),
    hostId: params.player.id,
    name: params.name,
    password: params.password,
    bo: params.bo,
    playerLimit: params.playerLimit,
    gameType,
    multiplier: params.multiplier || 10,
    pokerMode: params.pokerMode || "cash",
    buyIn,
    smallBlind: params.smallBlind || 5,
    bigBlind: params.bigBlind || 10,
    ante: params.ante ?? 0,
    createdAt: now,
    updatedAt: now,
    lastGame: null,
    game: newGame(null, [hostGamePlayer], {
      turnTimeout: params.turnTimeout,
      gameType,
    }),
    turnTimeout: params.turnTimeout,
    players: [
      {
        id: params.player.id,
        name: params.player.name,
        chipCount: 0,
        ...(isPoker ? { stack: buyIn, buyIn } : {}),
      },
    ],
  };

  return table;
};

export type JoinRejectReason = "password" | "full";

export const validateJoin = (
  table: Table,
  player: Player,
  password: string,
): JoinRejectReason | null => {
  const alreadyPresent = table.game.players.some(
    (item) => item.id === player.id,
  );

  if (
    table.password &&
    player.id !== table.hostId &&
    password !== table.password
  ) {
    return "password";
  }

  if (!alreadyPresent && table.game.players.length >= table.playerLimit) {
    return "full";
  }

  return null;
};

export const enterTable = (
  params: EnterTableParams,
): { error: Error | null; table: Table | null } => {
  const table = { ...params.table };

  const reason = validateJoin(table, params.player, params.password);
  if (reason) {
    return {
      error: new Error(
        reason === "password"
          ? t("error.passwordIncorrect")
          : t("error.tableFull", { limit: table.playerLimit }),
      ),
      table,
    };
  }

  const defaultBuyIn = table.buyIn ?? 1000;
  if (
    table.game.players.findIndex((item) => item.id === params.player.id) === -1
  ) {
    const tblPlayer = table.players.find(
      (item) => item.id === params.player.id && item.isRemoved,
    );
    const newGp = newGamePlayer(params.player);

    if (tblPlayer) {
      tblPlayer.isRemoved = false;
      newGp.chipCount = tblPlayer.chipCount;
      if (table.gameType === "poker") {
        newGp.stack = tblPlayer.stack ?? defaultBuyIn;
        newGp.buyIn = tblPlayer.buyIn ?? defaultBuyIn;
      }
    } else if (table.gameType === "poker") {
      newGp.stack = defaultBuyIn;
      newGp.buyIn = defaultBuyIn;
      newGp.chipCount = 0;
    }

    table.game.players = [...table.game.players, newGp];
  }

  if (table.players.findIndex((item) => item.id === params.player.id) === -1) {
    table.players = [
      ...table.players,
      {
        id: params.player.id,
        name: params.player.name,
        chipCount: 0,
        ...(table.gameType === "poker"
          ? { stack: defaultBuyIn, buyIn: defaultBuyIn }
          : {}),
      },
    ];
  }

  return {
    error: null,
    table,
  };
};

export const addTablePlayer = (table: Table, player: Player): Table => {
  const next: Table = {
    ...table,
    game: { ...table.game, players: [...table.game.players] },
    players: [...table.players],
  };

  const defaultBuyIn = table.buyIn ?? 1000;
  if (next.game.players.findIndex((item) => item.id === player.id) === -1) {
    const tblPlayer = next.players.find(
      (item) => item.id === player.id && item.isRemoved,
    );
    const newGp = newGamePlayer(player);
    if (tblPlayer) {
      newGp.chipCount = tblPlayer.chipCount;
      if (table.gameType === "poker") {
        newGp.stack = tblPlayer.stack ?? defaultBuyIn;
        newGp.buyIn = tblPlayer.buyIn ?? defaultBuyIn;
      }
      next.players = next.players.map((item) =>
        item.id === player.id ? { ...item, isRemoved: false } : item,
      );
    } else if (table.gameType === "poker") {
      newGp.stack = defaultBuyIn;
      newGp.buyIn = defaultBuyIn;
      newGp.chipCount = 0;
    }
    next.game.players = [...next.game.players, newGp];
  }

  if (next.players.findIndex((item) => item.id === player.id) === -1) {
    next.players = [
      ...next.players,
      {
        id: player.id,
        name: player.name,
        chipCount: 0,
        ...(table.gameType === "poker"
          ? { stack: defaultBuyIn, buyIn: defaultBuyIn }
          : {}),
      },
    ];
  }

  return next;
};

export const isTableMember = (table: Table, player: Player): boolean =>
  table.hostId === player.id ||
  table.players.some((item) => item.id === player.id && !item.isRemoved);

export const visibleTables = (
  tables: Table[],
  player: Player | null,
): Table[] =>
  !player || player.isAdmin
    ? tables
    : tables.filter((table) => isTableMember(table, player));

export const hostedTables = (
  tables: Table[],
  player: Player | null,
): Table[] =>
  !player ? [] : tables.filter((table) => table.hostId === player.id);

export const resetSession = (table: Table): Table => {
  const isPoker = table.gameType === "poker";
  const defaultBuyIn = table.buyIn ?? 1000;
  return {
    ...table,
    game: newGame(
      null,
      table.game.players.map((gp) => ({
        ...gp,
        chipCount: 0,
        ...(isPoker ? { stack: defaultBuyIn, buyIn: defaultBuyIn } : {}),
      })),
      { turnTimeout: table.turnTimeout, gameType: table.gameType },
    ),
    lastGame: null,
    players: table.game.players.map((item) => ({
      id: item.id,
      name: item.name,
      chipCount: 0,
      ...(isPoker ? { stack: defaultBuyIn, buyIn: defaultBuyIn } : {}),
    })),
    updatedAt: Date.now(),
  };
};
