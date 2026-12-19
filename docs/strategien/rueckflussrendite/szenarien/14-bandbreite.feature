# language: de
Funktionalität: Bandbreite der inneren Rendite
  Abschnitte: 5.2
  Jede Aktie wird vorsichtig, im Basisfall und optimistisch gerechnet. Rang, Hürde und Zielportfolio verwenden den Basisfall;
  die Spanne zeigt, wie stark er an den Annahmen hängt.

  Regel: Vorsichtig 10 % weniger Rückfluss und einen Prozentpunkt weniger Wachstum, optimistisch umgekehrt

    Szenario: Eine Aktie mit 5 % Wachstum
      Angenommen eine Aktie hat ein Rückflussniveau von 4 je Aktie, ein Wachstum von 5 % und einen Risikowert von 20 %
      Und der Kurs ist 100
      Wenn die Bandbreite berechnet wird
      Dann ergeben die drei Fälle etwa:
        | Fall         | Rendite |
        | vorsichtig   | 5,2 %   |
        | Basis        | 5,9 %   |
        | optimistisch | 6,5 %   |

    Szenario: Das vorsichtige Wachstum fällt nicht unter 0
      Angenommen eine Aktie hat ein Rückflussniveau von 4 je Aktie, ein Wachstum von 0,5 % und einen Risikowert von 20 %
      Und der Kurs ist 100
      Wenn die Bandbreite berechnet wird
      Dann rechnet der vorsichtige Fall mit einem Rückflussniveau von 3,6 und einem Wachstum von 0 %

    Szenario: Ein schon negatives Wachstum sinkt weiter
      Angenommen eine Aktie hat ein Rückflussniveau von 4 je Aktie, ein Wachstum von -2 % und einen Risikowert von 20 %
      Und der Kurs ist 100
      Wenn die Bandbreite berechnet wird
      Dann rechnet der vorsichtige Fall mit einem Rückflussniveau von 3,6 und einem Wachstum von -3 %
