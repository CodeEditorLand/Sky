#!/usr/bin/env bash
set -e

# Sky's dev server gets the Rust provider defines before Astro loads its config.
ScriptDir="$(CDPATH= cd -- "$(dirname "$0")" && pwd)"

. "$ScriptDir/../../Common/Source/RestBinary.source"

RestBinary="$(Resolve_Rest "$ScriptDir")"

ProviderOutput="$("$RestBinary" Provider)"

eval "$ProviderOutput"

exec astro dev --host "$@"
