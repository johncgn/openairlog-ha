"""Fluege als Passagier (Deadhead): eigene Zeit vor Abflug, kein Debriefing."""
from datetime import timedelta

import pytest

from conftest import leg, utc

OPT = {"basis_flughafen": "FRA", "briefing_minuten": 110, "debriefing_minuten": 30, "puffer_minuten": 30}


def _wien(code="BT"):
    # Echter Plan Januar 2027: als Passagier zum Simulator nach Wien und zurueck
    return [
        leg(code, "OS222", "FRA", "VIE", "2027-01-06T05:50", "2027-01-06T07:15"),
        leg("SIM", None, "VIE", "VIE", "2027-01-06T10:20", "2027-01-06T14:20"),
        leg("SIM", None, "VIE", "VIE", "2027-01-07T10:35", "2027-01-07T14:35"),
        leg(code, "OS215", "VIE", "FRA", "2027-01-07T16:10", "2027-01-07T17:40"),
    ]


def test_anreise_und_rueckflug_als_passagier(coordinator):
    [u] = coordinator(optionen=OPT)._umlaeufe(_wien())
    assert u["passagier"] is True and u["art"] == "flug"
    assert u["vor_ort"] == u["beginn"] == utc("2027-01-06T04:50")
    assert (u["briefing_minuten"], u["puffer_minuten"]) == (60, 0)
    assert u["ende"] == utc("2027-01-07T17:40")
    assert [l["passagier"] for l in u["legs"]] == [True, False, False, True]


def test_minuten_und_codes_einstellbar(coordinator):
    k = coordinator(optionen={**OPT, "passagier_minuten": 90, "codes_passagier": ["pax"]})
    [u] = k._umlaeufe(_wien("PAX"))
    assert u["vor_ort"] == utc("2027-01-06T04:20")
    [u] = k._umlaeufe(_wien("BT"))          # steht nicht mehr in der Liste
    assert u["passagier"] is False


def test_eigener_flug_bleibt_unveraendert(coordinator):
    [u] = coordinator(optionen=OPT)._umlaeufe(_wien(None))
    assert u["passagier"] is False
    assert u["beginn"] == utc("2027-01-06T04:00") and u["vor_ort"] == utc("2027-01-06T03:30")
    assert u["ende"] == utc("2027-01-07T18:10")


def test_nur_rueckflug_als_passagier(coordinator):
    plan = _wien(None)[:1] + _wien("BT")[3:]
    [u] = coordinator(optionen=OPT)._umlaeufe(plan)
    assert u["passagier"] is False
    assert u["beginn"] == utc("2027-01-06T04:00")
    assert u["ende"] == utc("2027-01-07T17:40")


def test_eigener_rueckflug_behaelt_debriefing(coordinator):
    [u] = coordinator(optionen=OPT)._umlaeufe(_wien("BT")[:1] + _wien(None)[3:])
    assert u["passagier"] is True
    assert u["ende"] == utc("2027-01-07T17:40") + timedelta(minutes=30)


@pytest.mark.parametrize("code", ["BT", "DH"])
def test_code_ohne_flugnummer_ist_kein_passagierflug(coordinator, code):
    [u] = coordinator(optionen=OPT)._umlaeufe(
        [leg(code, None, "FRA", "FRA", "2027-01-06T08:00", "2027-01-06T16:00")])
    assert u["passagier"] is False and u["puffer_minuten"] == 30
