// in the page (after capture.part.js): everyone on the Mount as the site shows them at that hour
view(250,250,0,300,1);await frames(4);await new Promise(r=>setTimeout(r,1500));await frames(4);const r=await grab('scene');return {r,st:sys.stats}
