"""Netz weg: letzten Dienstplan behalten und als offline markieren."""
import asyncio

import pytest

from openairlog.api import AuthFehler, OpenAirLogFehler
from openairlog.coordinator import UpdateFailed


class KaputteApi:
    def __init__(self, fehler):
        self.fehler = fehler

    async def fluege(self, von, bis):
        raise self.fehler


def bauen(coordinator, fehler, alt):
    k = coordinator()
    k.api = KaputteApi(fehler)
    k.data = alt
    k._offline_seit = None
    k._statistik, k._durchlauf = {}, 0
    return k


def test_netzfehler_mit_altem_stand_bleibt_verfuegbar(coordinator):
    alt = {"naechster": {"ziel_ort": "Kapstadt"}, "stand": "2026-11-24T07:58:00+00:00", "offline_seit": None}
    k = bauen(coordinator, OpenAirLogFehler("Netzwerkfehler bei /flights: Timeout"), alt)
    neu = asyncio.run(k._async_update_data())
    assert neu["naechster"]["ziel_ort"] == "Kapstadt"
    assert neu["offline_seit"] is not None and "Timeout" in neu["fehler"]
    # zweiter Fehlschlag: "offline seit" bleibt der erste Zeitpunkt
    zweiter = asyncio.run(k._async_update_data())
    assert zweiter["offline_seit"] == neu["offline_seit"]


def test_netzfehler_ohne_alten_stand_ist_fehler(coordinator):
    k = bauen(coordinator, OpenAirLogFehler("Netzwerkfehler"), None)
    with pytest.raises(UpdateFailed):
        asyncio.run(k._async_update_data())


def test_falscher_schluessel_wird_nicht_versteckt(coordinator):
    k = bauen(coordinator, AuthFehler("401"), {"naechster": {}})
    with pytest.raises(UpdateFailed):
        asyncio.run(k._async_update_data())
