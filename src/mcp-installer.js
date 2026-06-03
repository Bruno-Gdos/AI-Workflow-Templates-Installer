'use strict';

const fs = require('fs');
const path = require('path');

// ============================================================
// MCP Config file management
// ============================================================

/**
 * Returns the full path to the MCP config file for the given IDE.
 *   Windsurf     → ~/.codeium/windsurf/mcp_config.json
 *   Cursor       → ~/.cursor/mcp.json
 *   Antigravity  → ~/.gemini/antigravity/mcp_config.json
 *   Claude Code  → ~/.claude/settings.json
 *   Codex        → ~/.codex/config.toml
 */
function getMcpConfigPath(ide, home) {
  if (ide === 'windsurf') {
    return path.join(home, '.codeium', 'windsurf', 'mcp_config.json');
  }
  if (ide === 'antigravity') {
    return path.join(home, '.gemini', 'antigravity', 'mcp_config.json');
  }
  if (ide === 'claudecode') {
    return path.join(home, '.claude', 'settings.json');
  }
  if (ide === 'codex') {
    return path.join(home, '.codex', 'config.toml');
  }
  return path.join(home, '.cursor', 'mcp.json');
}

/**
 * Reads the existing MCP config file (if any) and returns it as an object.
 * Returns a skeleton `{ mcpServers: {} }` when the file doesn't exist or is invalid.
 */
function readMcpConfig(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!parsed.mcpServers) parsed.mcpServers = {};
      return parsed;
    }
  } catch {
    // corrupt / unreadable — start fresh
  }
  return { mcpServers: {} };
}

/**
 * Reads existing ~/.codex/config.toml and returns the parsed mcp_servers section.
 * Returns a skeleton `{ mcp_servers: {} }` when the file doesn't exist or has no section.
 */
function readCodexToml(filePath) {
  const result = { mcp_servers: {} };
  try {
    if (!fs.existsSync(filePath)) return result;
    const raw = fs.readFileSync(filePath, 'utf-8');
    // Extract existing [mcp_servers.*] table keys so we don't duplicate them
    const headerRe = /^\[mcp_servers\.([^\]]+)\]/gm;
    let m;
    while ((m = headerRe.exec(raw)) !== null) {
      result.mcp_servers[m[1]] = true;
    }
  } catch {
    // unreadable — start fresh
  }
  return result;
}

/**
 * Appends MCP server definitions to ~/.codex/config.toml in TOML format.
 * Each server becomes a [mcp_servers.<name>] table.
 * Existing entries are skipped (not overwritten).
 *
 * @param {string} filePath  Absolute path to config.toml.
 * @param {Object} servers   Map of serverName → config object to merge.
 * @returns {{ added: string[], skipped: string[] }}
 */
function mergeCodexToml(filePath, servers) {
  const existing = readCodexToml(filePath);
  const added = [];
  const skipped = [];

  let toAppend = '';
  for (const [name, serverConfig] of Object.entries(servers)) {
    if (existing.mcp_servers[name]) {
      skipped.push(name);
      continue;
    }
    toAppend += `\n[mcp_servers.${name}]\n`;
    for (const [k, v] of Object.entries(serverConfig)) {
      if (Array.isArray(v)) {
        toAppend += `${k} = [${v.map((i) => JSON.stringify(i)).join(', ')}]\n`;
      } else {
        toAppend += `${k} = ${JSON.stringify(v)}\n`;
      }
    }
    added.push(name);
  }

  if (toAppend) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.appendFileSync(filePath, toAppend, 'utf-8');
  }

  return { added, skipped };
}

/**
 * Merges selected MCP server definitions into an existing config
 * and writes the result to disk.
 *
 * @param {string} filePath  Absolute path to the MCP config JSON.
 * @param {Object} servers   Map of serverName → config object to merge.
 * @returns {{ added: string[], skipped: string[] }}
 */
function mergeMcpConfig(filePath, servers) {
  const config = readMcpConfig(filePath);
  const added = [];
  const skipped = [];

  for (const [name, serverConfig] of Object.entries(servers)) {
    if (config.mcpServers[name]) {
      skipped.push(name);
    } else {
      config.mcpServers[name] = serverConfig;
      added.push(name);
    }
  }

  // Ensure directory exists
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n', 'utf-8');

  return { added, skipped };
}

module.exports = {
  getMcpConfigPath,
  readMcpConfig,
  mergeMcpConfig,
  mergeCodexToml,
};
