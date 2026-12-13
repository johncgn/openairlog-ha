"""Bereitschaft: Reserve zuhause (REP) und Standby am Flughafen (SB_/STBY)."""
from datetime import timedelta

from conftest import leg, utc


def _plan():
    return [
        leg("REP", None, "FRA", "FRA", "2026-12-17T05:00", "2026-12-17T23:00", kategorie="standby"),
        leg("SB_S_LR_FF", None, "FRA", "FRA", "2026-12-19T04:00", "2026-12-19T16:00", kategorie="standby"),
        leg(None, "LH400", "FRA", "JFK", "2026-12-21T10:00", "2026-12-21T18:00"),
        leg(None, "LH401", "JFK", "FRA", "2026-12-23T00:00", "2026-12-23T08:00"),
    ]


def test_reserve_zuhause_ohne_anreise(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"})._umlaeufe(_plan())
    assert u[0]["code"] == "REP"
    assert u[0]["bereitschaft"] == "zuhause"
    assert u[0]["vor_ort"] is None


def test_standby_erst_90_minuten_nach_beginn(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"})._umlaeufe(_plan())
    assert u[1]["bereitschaft"] == "flughafen"
    assert u[1]["vor_ort"] == utc("2026-12-19T05:30")
    assert u[1]["puffer_minuten"] == 0


def test_flug_unveraendert_mit_puffer(coordinator):
    u = coordinator(profil={"base_airport": "EDDF"}, optionen={"puffer_minuten": 30})._umlaeufe(_plan())
    assert u[2]["bereitschaft"] is None
    assert u[2]["vor_ort"] == utc("2026-12-21T09:30")


def test_meldezeit_einstellbar(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"standby_meldezeit_minuten": 60})
    assert k._umlaeufe(_plan())[1]["vor_ort"] == utc("2026-12-19T05:00")


def test_eigene_reserveliste_hat_vorrang(coordinator):
    # Wer REP als Standby behandeln will, traegt nur RB ein
    k = coordinator(profil={"base_airport": "EDDF"}, optionen={"codes_reserve_zuhause": ["RB"]})
    assert k._umlaeufe(_plan())[0]["bereitschaft"] == "flughafen"


def test_auswahl_vor_der_reserve(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    u = k._umlaeufe(_plan())
    aktuell, naechster, anreise, reserve = k._auswahl(u, utc("2026-12-16T12:00"))
    assert naechster["code"] == "REP"            # sichtbar als naechster Dienst
    assert anreise["code"] == "SB_S_LR_FF"       # losfahren erst zum Standby
    assert aktuell is None and reserve is None


def test_waehrend_reserve_nicht_im_dienst(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    aktuell, naechster, anreise, reserve = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-17T10:00"))
    assert aktuell is None
    assert reserve["code"] == "REP"
    assert anreise["code"] == "SB_S_LR_FF"


def test_standby_begonnen_aber_noch_nicht_vor_ort(coordinator):
    k = coordinator(profil={"base_airport": "EDDF"})
    aktuell, _, anreise, _ = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-19T04:30"))
    assert aktuell is anreise                     # Anreise laeuft noch
    aktuell, _, anreise, _ = k._auswahl(k._umlaeufe(_plan()), utc("2026-12-19T06:00"))
    assert aktuell["code"] == "SB_S_LR_FF" and anreise["flugnummern"] == ["LH400", "LH401"]
