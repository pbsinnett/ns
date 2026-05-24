@echo off
echo Generating Chrome Extension icons using Inkscape and ImageMagick...

set SOURCE_FULL=logo.svg
set SOURCE_16=logo-16x16.svg

:: ==========================================
:: STEP 1: TOOLBAR ICONS (Direct Inkscape export)
:: ==========================================
echo Rendering transparent toolbar icons...
inkscape --export-filename=icon16.png --export-width=16 --export-height=16 %SOURCE_16%
inkscape --export-filename=icon32.png --export-width=32 --export-height=32 %SOURCE_16%
inkscape --export-filename=icon48.png --export-width=48 --export-height=48 %SOURCE_16%

:: ==========================================
:: STEP 2: STORE ICON (128x128 with padding)
:: ==========================================
echo Rendering and padding 128x128 Store Icon...
:: Have Inkscape render a perfect, transparent 96x96 PNG
inkscape --export-filename=temp_96.png --export-width=96 --export-height=96 %SOURCE_FULL%
powershell -command "Start-Sleep -Milliseconds 1000"
:: Have ImageMagick put that PNG in the dead-center of a transparent 128x128 box
magick temp_96.png -gravity center -background none -extent 128x128 PNG32:icon128.png

:: ==========================================
:: STEP 3: PROMO TILES (Dark Canvas)
:: ==========================================
echo Rendering Promo Tiles...
:: Have Inkscape render perfect transparent PNGs at the exact sizes we need
inkscape --export-filename=temp_180.png --export-width=180 --export-height=180 %SOURCE_FULL%
inkscape --export-filename=temp_400.png --export-width=400 --export-height=400 %SOURCE_FULL%
powershell -command "Start-Sleep -Milliseconds 1000"
:: Have ImageMagick mount those PNGs onto the #212121 background canvases
magick -size 440x280 canvas:#212121 temp_180.png -gravity center -composite PNG32:promo_tile_440x280.png
magick -size 1400x560 canvas:#212121 temp_400.png -gravity center -composite PNG32:marquee_1400x560.png
powershell -command "Start-Sleep -Milliseconds 1000"

:: ==========================================
:: STEP 4: CLEANUP
:: ==========================================
echo Cleaning up temporary files...
del temp_96.png
del temp_180.png
del temp_400.png

echo Done!
pause