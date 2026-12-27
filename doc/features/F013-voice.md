# F013 · Voice and accessibility

Baseline `223051a`. Support explicit speech input, transcript editing, typed fallback and keyboard access.

Added explicit browser speech input, transcript review and cancellation, live score text, a skip link and an accessible account dialog. In headless Chrome a simulated recognition result filled the question without submitting. A simulated denial left typing available. The keyboard skip link reached match navigation. The accessibility tree exposed a named dialog, live regions and named buttons. All five views fit at widths 320, 360, 768 and 1200 with 44 px minimum visible button height. A human screen-reader session and live microphone input remain open.
