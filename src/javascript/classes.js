(function(){
	var object_internals = new Map();
	
	// EVENT TYPES //
	
	// A base class for events
	AdvancedEvent = class extends CustomEvent
	{
		constructor(name)
		{
			super(name);
			object_internals.set(this, {});
		}
	};
	
	// ERROR TYPES //
	
	// A base class for errors
	AdvancedError = class extends Error
	{
		constructor(msg)
		{
			super(msg);
			object_internals.set(this, {});
		}
	};
	
	// This error is thrown when engine initialization fails.
	EngineInitialiationError = class extends AdvancedError
	{
		constructor(msg)
		{
			if (typeof(msg) != "string")
				msg = "Initialization error";
			super(msg);
		}
	};
	
	// CLASSES //
	
	AdvancedObject = class
	{
		constructor()
		{
			object_internals.set(this, {});
		}
	};
	
	HTMLAdvancedElement = class extends HTMLElement
	{
		constructor()
		{
			super();
			object_internals.set(this, {});
		}
		connectedCallback()
		{
			this.attachShadow({mode: "open"});
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
		attributeChangedCallback()
		{
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
		adoptedCallaback()
		{
			if ("refresh" in this)
			{
				this.refresh();
			}
		}
	};
	
	var render_refresh = [];
	AutoRefresh = class extends AdvancedObject
	{
		constructor()
		{
			super();
			render_refresh.push(this);
		}
		
		// A virtual function
		refresh()
		{
			return;
		}
	};
	HTMLAutoRefresh = class extends HTMLElement
	{
		constructor()
		{
			super();
			render_refresh.push(this);
		}
	};
	
	var ctimer_func = null;
	
	ctimer_func = function(){
		render_refresh.forEach((v)=>{
			if ("refresh" in v)
			{
				v.refresh();
			}
		});
	};
	setInterval(ctimer_func, 100);
	
	/*
		A StorageUnit is an object that contains a map of segments.
		Each segment identifier is a 16-bit word integer, which
		supports a buffer of 65,536 bytes. To save memory, none of
		the segments are initialized until their bytes are written,
		so the `buffer` property stores the total number of segments
		loaded, followed by an array of segment identifiers, then
		for each segment identifier, a 65,536 byte buffer for that
		segment.
		
		This is the base class for any AdvancedObject that stores
		persistent data. It can be used to create a File object
		with it.
	*/
	StorageUnit = class extends AdvancedObject
	{
		constructor()
		{
			super();
			var item = object_internals.get(this);
			var map = new Map();
			item.segments = map;
		}
		
		// An ArrayBuffer containing segments.
		get buffer()
		{
			// Retrieve the segments, and compute the total size
			// of the buffer
			var item = object_internals.get(this);
			var segments = item.segments;
			var keys = Array.from(segments.keys());
			var count = keys.length;
			var base_size = 2 + count * 2;
			var segment_size = count * 65536;
			var total_size = base_size + segment_size;
			
			// Create a new ArrayBuffer
			var buffer = new ArrayBuffer(total_size);
			var dv = new DataView(buffer);
			var bytes = new Uint8Array(buffer);
			
			// Write the storage data directly into the buffer
			dv.setUint16(0, count, true);
			for (var i=0; i<count; i++)
			{
				var segid = keys[i];
				var segment = segments.get(segid);
				dv.setUint16(i*2+2, segid, true);
				var offset = base_size + i * 65536;
				bytes.set(new Uint8Array(segment), offset);
			}
			
			// Return the total buffer
			return buffer;
		}
		set buffer(v)
		{
			// Make sure the attribute is a storage unit
			if (!v instanceof ArrayBuffer)
				return;
			
			// Make sure there is enough room for the storage unit
			var total_size = v.byteLength;
			if (total_size < 4) return;
			
			// Create a DataView and check the total size
			var dv = new DataView(v);
			var count = dv.getUint16(0, true);
			var base_size = 2 + count * 2;
			var segment_size = count * 65536;
			var expected_size = base_size + segment_size;
			if (total_size < expected_size) return;
			
			// Create a segment map for each segment
			var segments = new Map();
			for (i=0; i<count; i++)
			{
				var segid = dv.getUint16(i*2+2, true);
				var offset1 = i * 65536 + base_size;
				var offset2 = offset1 + 65536;
				var segment = v.slice(offset1, offset2);
				if (!segments.has(segid))
					segments.set(segid, segment);
			}
			
			// Store the storage segment map to the output
			var item = object_internals.get(this);
			item.segments = segments;
		}
		
		// Returns a BigInt value that specifies the far pointer that
		// makes up the given segid and offset.
		static makePointer(segid, offset)
		{
			if (typeof(segid) != "number") return 0n;
			if (typeof(offset) != "number") return 0n;
			if (Number.isNaN(segid)) return 0n;
			if (Number.isNaN(offset)) return 0n;
			segid = Math.floor(segid);
			offset = Math.floor(offset);
			return (BigInt(segid&0xFFFF) << 16n) | (BigInt(offset & 0xFFFF));
		}
		
		static pointerSegment(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			return Number(ptr >> 16n) & 0xFFFF;
		}
		
		static pointerOffset(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			return Number(ptr) & 0xFFFF;
		}
		
		// Reads a slice of data from memory
		getSlice(ptr, size)
		{
			if (typeof(ptr) != "bigint") return new ArrayBuffer(0);
			if (typeof(size) != "number") return new ArrayBuffer(0);
			if (Number.isNaN(size) || (size <= 0)) return new ArrayBuffer(0);
			var sliceval = new ArrayBuffer(size);
			var bytes = new Uint8Array(sliceval);
			for (var i=0; i<size; i++)
			{
				var idb = ptr + BigInt(i);
				var b = this.getByte(idb);
				bytes[i] = b;
			}
			return bytes.buffer;
		}
		
		// Writes a slice of data into memory
		putSlice(ptr, buff)
		{
			if (typeof(ptr) != "bigint") return;
			if (!buff instanceof ArrayBuffer) return;
			var bytes = new Uint8Array(buff);
			var count = bytes.length;
			for (var i=0; i<count; i++)
			{
				var b = bytes[i];
				var idb = BigInt(i) + ptr;
				this.putByte(idb, b);
			}
		}
		
		// A method to read a fixed-length string from memory
		getString(idb, size)
		{
			if (typeof(idb) != "bigint") return "";
			if (typeof(size) != "number") return "";
			if (Number.isNaN(size)) return "";
			var bslice = this.getSlice(idb, size);
			var bytes = Array.from(new Uint8Array(bslice));
			return String.fromCharCode(...bytes);
		}
		
		// Writes a fixed-length string `str` into memory. If the
		// string is longer than `size`, it is sliced to fit the
		// given `size` value.
		putString(idb, size, str)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(size) != "number") return;
			if (Number.isNaN(size)) return;
			size = Math.ceil(size);
			if (size <= 0) return;
			
			// Create a source and destination pair
			var bytes = new Uint8Array(size);
			var src = Uint8Array.from(str, (v)=>v.toCharCode(0)&0xFFFF);
			
			// Find the minimum size that is needed to write the string
			var total = Math.min(src.length, bytes.length);
			var slice = src.slice(0, total);
			bytes.set(slice, 0);
			
			// Write into the buffer
			this.putSlice(idb, slice);
		}
		
		// A method that reads a Byte value from a buffer
		getByte(ptr)
		{
			if (typeof(ptr) != "bigint") return 0;
			var segment = StorageUnit.pointerSegment(ptr);
			var offset = StorageUnit.pointerOffset(ptr);
			var item = object_internals.get(this);
			var segments = item.segments;
			if (!segments.has(segment)) return 0;
			var buffer = segments.get(segment);
			var dv = new DataView(buffer);
			return dv.getUint8(offset);
		}
		
		// A method that writes a byte directly to the buffer
		putByte(ptr, value)
		{
			if (typeof(ptr) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value) & 0xFF;
			var segid = StorageUnit.pointerSegment(ptr);
			var offset = StorageUnit.pointerOffset(ptr);
			var item = object_internals.get(this);
			var segments = item.segments;
			var buffer = new ArrayBuffer(65536);
			if (segments.has(segid))
				buffer = segments.get(segid);
			else
				segments.set(segid, buffer);
			var dv = new DataView(buffer);
			dv.setUint8(offset, value);
		}
		
		// Reads a word value into the buffer.
		getWord(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var b1 = this.getByte(idb);
			var b2 = this.getByte(idb+1);
			return (b1 >> 8) | b2;
		}
		
		// Writes a word value into the buffer.
		putWord(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value) & 0xFFFF;
			var b1 = (value >> 8) & 0xFF;
			var b2 = value & 0xFF;
			this.putByte(idb, b1);
			this.putByte(idb, b2);
		}
		
		// Reads a double-word value from the buffer.
		getDWord(idb)
		{
			if (typeof(idb) != "bigint") return;
			var w1 = this.getWord(idb);
			var w2 = this.getWord(idb+2);
			return (w1 << 16) | w2;
		}
		
		// Writes a double-word into the buffer.
		putDWord(idb, dw)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(dw) != "number") return;
			if (Number.isNaN(dw)) return;
			dw = Math.floor(dw) & 0xFFFFFFFF;
			var w1 = (dw >> 16) & 0xFFFF;
			var w2 = dw & 0xFFFF;
			this.putWord(idb, w1);
			this.putWord(idb+2, w2);
		}
		
		// Reads a short integer value from the buffer.
		getInteger(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var unsigned = this.getWord(idb);
			if (unsigned >= 32768)
				return unsigned - 65536;
			return unsigned;
		}
		
		// Writes a short integer value into the buffer.
		putInteger(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value);
			var unsigned = value;
			if (value < 0)
				unsigned = unsigned + 65536;
			unsigned = unsigned & 0xFFFF;
			this.putWord(idb, unsigned);
		}
		
		// Reads a long integer from the buffer.
		getLong(idb)
		{
			if (typeof(idb) != "bigint") return 0;
			var value = this.getDWord(idb);
			if (value >= 2147483648)
				value = value - 4294967296;
			return value;
		}
		
		// Writes a long integer value into the buffer.
		putLong(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value);
			if (value < 0)
				value = value + 4294967296;
			value = value & 0xFFFFFFFF;
			this.putDWord(idb, value);
		}
		
		// Reads an emulated floating point value from the buffer.
		// It uses a custom precision handler to determine the
		// precision of the floating point, by dividing the
		// integer value by a large value, so the result may
		// not be a valid native integer for external programs.
		getFloat(idb)
		{
			if (typeof(idb) != "bigint") return NaN;
			var lv = this.getLong(idb);
			return lv / 4194304;
		}
		
		// Writes an emulated floating point value into the buffer.
		// It uses a custom precision handler to determine the
		// precision of the floating point, by dividing the
		// integer value by a large value, so the result may
		// not be a valid native integer for external programs.
		putFloat(idb, value)
		{
			if (typeof(idb) != "bigint") return;
			if (typeof(value) != "number") return;
			if (Number.isNaN(value)) return;
			value = Math.floor(value * 4194304);
			this.putLong(idb, value);
		}
	};
	
	/*
		A StepQueue enqueues Promise objects that can resolve
		immediately on the next frame, or the frame afterwards
		of up to 256 steps.
	*/
	StepQueue = class extends AdvancedObject
	{
		constructor()
		{
			super();
			var item = object_internals.get(this);
			item.queue = [];
		}
		
		async defer()
		{
			var item = object_internals.get(this);
			return await new Promise((resolve)=>{
				item.queue.push(resolve);
			});
		}
		
		refresh()
		{
			var item = object_internals.get(this);
			var queue = item.queue;
			for (var i=0; i<256; i++)
			{
				if (queue.length <= 0) break;
				var t = queue.shift();
				t();
			}
		}
	};

	/*
		A collection of color values
	*/
	var color_value_array = [
		"#000000",
		"#00007F",
		"#007F00",
		"#007F7F",
		"#7F0000",
		"#7F007F",
		"#7F7F00",
		"#BFBFBF",
		"#3F3F3F",
		"#0000FF",
		"#00FF00",
		"#00FFFF",
		"#FF0000",
		"#FF00FF",
		"#FFFF00",
		"#FFFFFF"
	];
	var color_idents = [
		"black",
		"darkblue",
		"green",
		"oceanblue",
		"darkred",
		"purple",
		"orange",
		"silver",
		"gray",
		"blue",
		"lime",
		"cyan",
		"red",
		"magenta",
		"yellow",
		"white"
	];
	var color_names = [
		"Black",
		"Dark Blue",
		"Green",
		"Oean Blue",
		"Dark Red",
		"Purple",
		"Orange",
		"Silver",
		"Gray",
		"Blue",
		"Lime",
		"Cyan",
		"Red",
		"Magenta",
		"Yellow",
		"White"
	];

	/*
		The base service object for displaying colors
	*/
	ColorService = Object.freeze({

		// Color constants
		BLACK: 0,
		DArk_BLUE: 1,
		GREEN: 2,
		OCEAN_BLUE: 3,
		DARK_RED: 4,
		PURPLE: 5,
		ORANGE: 6,
		SILVER: 7,
		GRAY: 8,
		BLUE: 9,
		LIME: 10,
		CYAN: 11,
		RED: 12,
		MAGENTA: 13,
		YELLOW: 14,
		WHITE: 15,

		// Obtain the color components given an index
		getColor(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			var va = color_value_array[id];
			if (va.slice(0, 1) != "#")
				return [0, 0, 0];
			if (va.length() != 7)
				return [0, 0, 0];
			var r = va.slice(1, 3);
			var g = va.slice(3, 5);
			var b = va.slice(5, 7);
			r = Number.parseInt(r, 16);
			g = Number.parseInt(g, 16);
			b = Number.parseInt(b, 16);
			if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b))
				return [0, 0, 0];

			return [r/255, g/255, b/255];
		},

		// Obtain the identifier of a given color
		getColorIdentifier(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			return color_idents[id];
		},

		// Obtain the name of a color given its ID
		getColorName(id)
		{
			if (Number.isInt(id))
				return [0, 0, 0];
			id = id & 0xF;
			return color_names[id];
		},

		// Find the nearest Color ID
		nearestColor(r, g, b)
		{
			if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b))
				return NaN;
			var vmin = 1;
			var vmax = 0;
			var imin = NaN;
			var imax = NaN;
			var v = (r + g + b) / 3;
			
			// Iterate through each entry, to determine which index is closer
			for (var id=0; id<16; id++)
			{
				var [rv, gv, bv] = ColorService.getColor(id);
				var iv = (rv + gv + bv) / 3;
				if (iv < vmin && iv >= v)
				{
					vmin = iv;
					imin = id;
				}
				if (iv >= vmax && iv < v)
				{
					vmax = iv;
					imax = id;
				}
			}

			if (Number.isNaN(imax)) return imin;
			return imax;
		}
	});

	FilterText = async function(msg)
	{
		var res = msg;
		var original = msg;
		var obj = await new Promise(async (resolve, reject)=>{
			var req = new XMLHttpRequest();
			req.responseType = "json";
			req.open("GET", "https://knights-of-valiance.github.io/knights-of-valiance/resrc/misc/json/profanity_list.json")
			req.onload = ()=>{
				if (req.status != 200)
				{
					resolve(null);
					return;
				}
				var result = req.response;
				var keys = Object.keys(result);
				var reasons = [];

				// Go through each category and process its results
				keys.forEach((v)=>{
					var blacklist = v.blacklist;
					var replacement = v.more_acceptable;
					// If there are no suggestions, then the default is to
					// replace each match with its asterisks.
					if (!replacement instanceof Array)
					{
						blacklist.forEach((ent)=>{
							var k = "#".repeat(ent.length);
							res = res.replaceAll(ent, k);
						});
						return;
					}

					// If there are suggestions, one is picked at random.
					blacklist.forEach((ent)=>{
						var rnd = Math.random() * replacement.length;
						rnd = Math.floor(rnd);
						var rep = replacement[rnd];
						if (rep)
						{
							res = res.replaceAll(ent, rep);
						}
					});
				});
				var obj = {};
				var meta = {};
				meta.text = res;
				object_internals.set(obj, meta);
				obj.__proto__ = FilterText.prototype;
				resolve(obj);
			};
			req.onerror = ()=>{
				resolve(null);
			};
			req.onabort = ()=>{
				resolve(null);
			};
			req.send("");
		});

		return obj;
	};

	FilterText.prototype = {

		get text()
		{
			var meta = object_internals.get(this);
			return meta.text;
		}

	};

	if ("LanguageModel" in globalThis)
	{
		HTMLChatbotPanel = class extends HTMLAdvancedElement
		{
			constructor()
			{
				super();
				var meta = object_internals.get(this);
				meta.mode = "main";
				meta.resolve_init = null;
				eeta.promise = null;
				meta.body = null;
				meta.input = null;
				meta.status = null;
				meta.button = null;
				meta.panel = null;
				meta.blocked = null;
				meta.progress = null;
				meta.model = null;
				meta.cooldown = false;
				meta.statusBox = null;
				meta.statusText = "";

				meta.promise = new Promise((resolve)=>{
					meta.resolve_init = resolve;
				})
			}
			connectedCallback()
			{
				var root = this.attachShadow({mode: "open"});
				var meta = object_internals.get(this);
				var style = document.createElement("style");
				style.innerText = `
					:host
					{
						background: #307050;
						color: #D3FFA9;
						font: 14pt sans-serif;
					}
					section
					{
						overflow: hidden;
						margin: 0.3cm;
						background: #146030;
						overflow: auto;
					}
					:heading
					{
						font: 15pt sans-serif;
						font-weight: bolder;
						font-style: none;
						text-decoration: none;
						color: inherit;
						filter: none;
						padding: 0cm;
						margin: 0.3cm 0.1cm;
					}
					article.request
					{
						background: #509F43;
						color: #A3FF9B;
						padding: 0.3cm;
						margin: 0.1cm;
						border-radius: 0.3cm;
						font: 8pt sans-serif;
						text-align: right;
						box-align: right;
					}
					article.response
					{
						background: #147030;
						color: #70FF50;
						padding: 0.14cm;
						margin: 1.0cm;
						border-radius: 0.14cm;
						font: 12pt sans-serif;
						text-align: left;
						box-align: left;
					}
					article.status
					{
						color: #FFFFFF7F;
					}
					h1
					{
						font: 30pt sans-serif;
						font-weight: bold;
						font-style: none;
					}
					h2
					{
						font: 24pt sans-serif;
						font-weight: bolder;
						font-styile: italic;
					}
					h3
					{
						font: 20pt sans-serif;
						font-weight: bold;
						font-style: italic;
					}
					div.warning,section.warning,article.warning
					{
						background: #736F03;
						color: #FFF314;
						border: 2pt solid #FFFE34;
						border-radius: 0.4cm;
						padding: 0.33cm;
						margin: 0.1cm;
					}
					div.error,section.error,article.error
					{
						background: #7F1410;
						color: #FF2020;
						border: 2pt solid #FF2020;
						border-radius: 0.3cm;
						margin: 0.27cm;
						font: 14pt sans-serif;
					}
					input[type="text"]
					{
						background: #0F7B03;
						color: #7FFF5B;
						font: 8pt sans-serif;
						overflow: auto;
						padding: 0.1cm;
						border-radius: 0.1cm;
						text-align: left;
					}
					button
					{
						background: #7F7F7F;
						color: #FFFFFF;
						font: 10pt sans-serif;
						padding: 0.3cm;
						overflow: hidden;
						border-radius: 0.1cm;
						box-shadow: inset -0.2cm -0.2cm 0.3cm #0000007F, inset 0.15cm 0.15cm 0.2cm #FFFFFF7F;
						border: none;
						font-weight: none;
					}
					button:active
					{
						box-shadow: inset 0.2cm 0.2cm 0.3cm #0000007F, inset -0.15cm -0.15cm 0.2cm #FFFFFF7F;
					}
					a[href^="https://"]::before
					{
						content: "🔗";
					}
					a[href^="mailto:"]::before
					{
						content: "✉";
					}
					a[href^="tel:"]:before
					{
						content: "📞";
					}
					a
					{
						text-decoration: none;
						color: inherit;
						font-weight: bolder;
					}
					a:hover
					{
						text-decoration: solid underline;
					}
					::selection
					{
						background: #EFFFE6;
						color: #057B34;
					}
				`;
				root.appendChild(style);
				var body = document.createElement("main");
				body.style = `
					position: absolute;
					left: 0%;
					top: 0%;
					width: 100%;
					height: calc((100%) - (0.3cm) - (14pt) - (2px));
					overflow: auto;
				`;
				root.appendChild(body);
				var footer = document.createElement("footer");
				footer.style = `
					position: absolute;
					left: 0%;
					top: calc((100%) - (0.3cm) - (14pt) - (2px));
					width: 100%;
					height: calc((0.3cm) = (14pt) + (2px));
					overflow: auto;
				`;
				root.appendChild(footer);
				meta.body = body;
				var input = document.createElement("input");
				input.type = "text";
				input.style = `
					position: absolute;
					left: 0cm;
					top: 0cm;
					width: calc((100%) - (200px));
					height: 100%;
					overflow: auto;
				`;
				footer.appendChild(input);
				meta.input = input;
				var button = document.createElement("button");
				button.style = `
					position: absolute;
					left: calc((100%) - (200px));
					top: 0cm;
					width: 200px;
					height: 100%;
					overflow: hidden;
				`;
				button.innerText = ">>";
				footer.appendChild(button);
				var status_header = document.createElement("div");
				status_header.classList.add("status");
				var status_h1 = document.createElement("h1");
				status_h1.innerText = "Status";
				status_header.appendChild(status_h1);
				body.appendChild(status_header);
				var warning = document.createElement("warning");
				warning.innerText = "WARNING: This chat room uses AI. Conversations may not be as expected, and in some cases, the AI may typically give inappropriate responses.";
				status_header.appendChild(warning);
				
				var slot = document.createElement("slot");
				body.appendChild(slot);

				body.onclick = (ev)=>{
					if (ev.button != 0)
					{
						ev.preventDefault();
						if (ev.button == 2)
						{
							of ("openContextMenu" in this)
								this.openContextMenu();
						}
					}
				}

				button.onclick = (ev)=>{
					if (ev.button != 0)
					{
						ev.preventDefault();
						return;
					}
					var text = input.text;
					input.text = "";
					this.prompt(text);
				}

				meta.init_resolve();
			}

			get user()
			{
				if (this.hasAttribute("user"))
					return this.getAttribute("user");
				return "Me";
			}
			get displayName()
			{
				if (this.hasAttribute("name"))
					return this.getAttribute("name");
				return "";
			}

			postStatus(text)
			{
				var meta = object_internals.get(this);
				if (typeof(text) == "string")
				{
					var section = document.createElement("article");
					section.classList.add("status");
					var small = document.createElement("small");
					section.appendChild(small);
					meta.body.appendChild(section);
					small.innerText = text;
					return;
				}
				if (text instanceof Error)
				{
					var section = document.createElement("article");
					section.classList.add("error");
					var name = document.createElement("h1");
					name.innerText = text.name;
					section.appendChild(name);
					var msgb = document.createElement("p");
					msgb.innerText = text.message;
					section.appendChild(msgb);
					meta.body.appendChild(section);

					// Handle AggregateError entries
					if (text instanceof AggregateError)
					{
						var errlist = text.errors;
						errlist.forEach((entry)=>{
							this.alertStatus(entry);
						});
					}
					return;
				}
			}

			say(text)
			{
				if (typeof(text) != "string")
					return;
				
				var meta = object_internals.get(this);

				// Wait for the connection to start
				await meta.promise;

				var body = meta.body;

				// Message input
				var article = document.createElement("article");
				article.classList.add("request");
				body.appendChild(article);

				// Determine the user
				if (this.hasAttribute("user"))
				{
					var h1 = document.createElement("h1");
					h1.innerText = this.getAttribute("user");
					article.appendChild(h1);
				}

				// Message
				var msg = document.createElement("p");
				msg.innerText = text;
				article.appendChild(msg);
			}
			reply(text)
			{
				if (typeof(text) != "string")
					return;
				if (typeof(text) != "string")
					return;
				var meta = object_internals.get(this);
				await meta.promise;
				var body = meta.body;

				var article = document.createElement("article");
				article.classList.add("reply");
				body.appendChild(article);
				if (this.hasAttribute("name"))
				{
					var h1 = document.createElement("h1");
					h1.innerText = this.getAttribute("name");
					article.appendChild(h1);
				}
				var p = document.createElement("p");
				p.innerText = text;
				article.appendChild(p);
			}
			async prompt(text)
			{
				if (typeof(text) != "string")
					return;
				var meta = object_internals.get(this);
				try
				{
					// Closed when the program is cooled down
					if (meta.cooldown) return;
					meta.cooldown = true;
					if (this.model == null)
						{

						// Initial model
						var format = {
							expectedInputs: [
								{
									type: "text",
									languages: ["en", "fr", "jp"]
								}
							],
							expectedOutputs: [
								{
									type: "text",
									languages: ["en", "fr", "jp"]
								}
							]
						}

						this.postStatus("Checking model availability...");
						// Check the status of the model
						var status = await LanguageModel.availability(format);
						if (status == "unavailable")
						{
							meta.cooldown = false;
							// Not supported yet
							this.showError("AI models are not supported.");
							return;
						}

						// If a download is available, show the user a full screen prompt.
						if (status == "downloadable")
						{
							this.postStatus("Requires download");

							var promise = new Promise(async (resolve)=>{
								var msg = document.createElement("article");
								msg.classList.add("alert");
								meta.body.appendChild(msg);
								var hdr = document.createElement("h1");
								hdr.innerText = "Download available";
								msg.appendChild(hdr);
								var p = document.createElement("p");
								msg.appendChild(p);
								p.innerText = "Please click the button below to download.";
								var btn = document.createElement("button");
								btn.innerText = "Download";
								msg.appendChild(btn);
								btn.onclick = (ev)=>{
									if (ev.button != 0)
									{
										ev.preventDefault();
										return;
									}
									resolve();
									meta.body.removeChild(msg);
								}
							});
							await promise;
						}
						if (status != "downloading")
						{
							meta.cooldown = false;
							return;
						}
						var initial_prompts = [];

						// Append the 'model' attribute
						var base_prompt = "";

						// Initializing fetch request
						var fetchreq = await fetch("resrc/misc/m");
						if (fetchreq.ok)
						{
							var body = fetchreq.body;
							this.postStatus("Requesting system prompt...");
							var reader = await body.getReader();
							while (true)
							{
								var response = await reader.read();
								if (response.done)
									break;
								var chunk = response.value;
								var str = String.fromCharCode(...chunk);
								base_prompt += str;
							}
						}

						if (this.hasAttribute("model"))
						{
							var pr = this.getAttribute("model");
							base_prompt += pr;
						}

						// Add to the initial prompt
						initial_prompts.push({
							role: "system",
							content: base_prompt
						});

						format.monitor = (monitor)=>{
							monitor.downloadprogress = (event)=>{
								if (event.lengthComputable)
								{
									var lens = event.loaded / event.total;
									lens *= 100;
									var pstr = Math.floor(lens);
									var str = `Downloading ${pstr}%`;
									this.postStatus(str);
									return;
								}
								this.postStatus("Downloading...");
							}
						};

						format.initialPrompts = initial_prompts;
						
						var model = await LanguageModel.create(format);
						if (model != null)
						{
							this.model = model;
						}
					}
					
					var model = this.model;

					var prompt = [
						{
							role: "user",
							content: [
								{
									type: "text",
									value: text
								}
							],
							prefix: false
						}
					];
					this.postStatus("Measuring token usage...");
					var usage = await model.measureContextUsage(prompt);
					var current = model.contextUsage;
					var total = model.contextWindow;
					var res = current + usage;
					if (res >= total)
					{
						this.status = "";
						meta.cooldown = false;
						this.showError("Your tokens have run out. Try again later.");
						return;
					}

					this.postStatus("Fetching response...");
					var response = await model.promptStreaming(prompt);

					var reader = await response.getReader();
					var response_box = document.createElement("article");
					response_box.classList.add("reply");
					meta.body.appendChild(response_box);
					response_box.style = `
						text-align: left;
					`;
					var reply = "";
					while (true)
					{
						var chunk = await reader.read();
						if (chunk.done) break;
						var data = chunk.value;
						var str = String.fromCharCode(...data);
						var span = document.createElement("span");
						span.innerText = str;
						reply += str;
						response_box.appendChild(span);
					}
					meta.body.removeChild(response_box);
					this.reply(reply);

					meta.cooldown = false;
				}
				catch (err)
				{
					this.postStatus(err);
					meta.cooldown = false;
					return;
				}
			}
		};
		customElements.define("chatbot-panel", HTMLChatbotPanel);
	}
	
	/*
		The basic unit of gaming. This is where player formation is stored.
	*/
	GameData = class extends StorageUnit
	{
		// The difficulty level of the game
		static Difficulty = Object.freeze({
			
			// Easy difficulty. Player can save, and restores from the previous
			// warp location.
			EASY: 0,

			// Modest and balanced difficulty. Player will respawn from the most recenlty
			// visited Inn, and is limited to saving progress within an Inn check-in.
			MEDIUM: 1,

			// Great for expert gamers. The player may respawn only within the first
			// known location of the current chapter, and can only save progress
			// when prompted at the end of each chapter.
			HARD: 2

		});

		// Character selection. See the "characters" directory.
		static CharacterID = Object.freeze({

			FLUFFTAIL: 0,
			TY: 1
			
		});

		// Stat condition to display
		static StatCondition = Object.freeze({

			HEALTH: 0,
			MANA: 1,
			LUCK: 2,
			AGILITY: 3,
			STAMINA: 4,
			CHARISMA: 5,
			INTELLIGENCE: 6,
			STRENGTH: 7

		});

		// The layout of the UI
		static UILayoutMode = Object.freeze({

			NONE: 0,
			MINIMAL: 1,
			MODERATE: 2,
			DETAILED: 3

		});

		// Constructor
		constructor()
		{
			super();

			// Initial stat values
			for (var i=0; i<2; i++)
			{
				for (var j=0; j<8; j++)
				{
					this.setStatValue(i, j, 10);
				}
			}
		}
		
		// Word values for different data types (compressed into bits)
		get generalWord()
		{
			return this.getWord(0n);
		}
		set generalWord(v)
		{
			this.putWord(0n, v);
		}
		get audioWord()
		{
			return this.getWord(2n);
		}
		set audioWord(v)
		{
			this.putWord(2n, v);
		}
		get videoWord()
		{
			return this.getWord(4n);
		}
		set videoWord(v)
		{
			this.putWord(4n, v);
		}
		get inputWord()
		{
			return this.getWord(6n);
		}
		set inputWord(v)
		{
			this.putWord(6n, v);
		}

		getStatValue(character, stat)
		{
			if (typeof(character) != "number")
				return 0;
			if (typeof(stat) != "number")
				return 0;
			if (!Number.isInt(character))
				return 0;
			if (!Number.isInt(stat))
				return 0;
			if (character < 0 || character >= 2)
				return 0;
			if (stat < 0 || stat >= 8)
				return 0;
			var addr = mk_fp(0x10, character*8+stat*2);
			return this.getWord(addr)
		}

		setStatValue(character, stat, value)
		{
			if (typeof(character) != "number")
				return;
			if (typeof(stat) != "number")
				return;
			if (typeof(value) != "number")
				return;
			if (!Number.isInt(character))
				return;
			if (!Number.isInt(stat))
				return;
			if (character < 0 || character >= 2)
				return;
			if (stat < 0 || stat >= 8)
				return;
			var addr = StorageUnit.makePointer(0x10, character*8+stat*2);
			this.putWord(addr, value);
		}

		// An integer value that defines the difficulty
		get difficulty()
		{
			var gw = this.generalWord;
			return (gw & 0x3)
		}
		set difficulty(v)
		{
			if (!Number.isInt(v)) return;
			v = v & 0x3;
			if (v >= 3) return;
			var gw = this.generalWord;
			var wm = gw & (~0x3);
			gw = wb | v;
			this.generalWord = gw;
		}

		// Selected character from the previous action
		get selectedCharacter()
		{
			var gw = this.generalWord;
			gw = gw >> 2;
			return (gw & 0x1);
		}
		set selectedCharacter(v)
		{
			if (!Number.isInt(v)) return;
			v &= 0x1;
			var gw = this.generalWord;
			var wv = v << 2;
			var hw = gw & ~(0x1 << 2);
			this.generalWord = hw | wv;
		}

		// The state of the game's save data. Set if the game is being saved.
		// This is implemented so that the player can be presented with a
		// message if the engine crashes.
		get recoveryState()
		{
			return (this.generalWord & 0x10) != 0;
		}
		set recoveryState(v)
		{
			if (v)
				this.generalWord |= 0x10;
			else
				this.generalWord &= 0x10;
		}

		// Last known player world identifier
		get worldId()
		{
			var addr = StorageUnit.makePointer(0x22, 0);
			return this.getString(addr, 0x40);
		}
		set worldId(s)
		{
			var addr = StorageUnit.makePointer(0x22, 0);
			this.putString(addr, 0x40);
		}

		// Last known X coordinate
		get worldX()
		{
			var addr = StorageUnit.makePointer(0x22, 0x40);
			return this.getWord(addr);
		}
		set worldX(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x40);
			this.putWord(addr, v);
		}

		// Last known Y coordinate
		get worldY()
		{
			var addr = StorageUnit.makePointer(0x22, 0x42);
			return this.getWord(addr);
		}
		set worldY(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x42);
			this.putWord(addr, v);
		}

		// The total number of available respawn chances. By using each one,
		// the player can respawn at the most recently recorded position.
		get availableRespawnChances()
		{
			var addr = StorageUnit.makePointer(0x22, 0x48);
			return this.getWord(addr);
		}
		set availableRespawnChances(v)
		{
			var addr = StorageUnit.makePointer(0x22, 0x48);
			this.putWord(addr, v);
		}

		// Whether the player has used the first Respawn Chance. This will
		// only be useful if the difficulty is set to Hard. Once the first
		// Respawn Chance is used, the party can no longer Warp outside
		// of battle, and suffers with a reduction in defense.
		get hasUsedRespawnChance()
		{
			return (this.generalWord & 0x100) != 0;
		}
		set hasUsedRespawnChance(v)
		{
			if (v)
				this.generalWord |= 0x100;
			else
				this.generalWord &= ~0x100;
		}

		// Whether the game has detected cheating. If this flag is set, then
		// the game usually would alter its mechanics to make gameplay more
		// difficult.
		get cheatDetected()
		{
			return (this.generalWord & 0x200) != 0;
		}
		set cheatDetected(v)
		{
			if (v)
				this.generalWord |= 0x200;
			else
				this.generalWord &= ~0x200;
		}

		// This flag is set when the game is completed.
		get isCompleted()
		{
			return (this.generalWord & 0x8000) != 0;
		}
		set isCompleted(v)
		{
			if (v)
				this.generalWord |= 0x8000;
			else
				this.generalWord &= ~0x8000;
		}

		// Whether or not the user has consented to having gameplay data
		// logged. The implementation should comply with this, and only
		// post gameplay data to webhooks when necessary.
		get optedIn()
		{
			return (this.generalWord & 0x400) != 0;
		}
		set optedIn(v)
		{
			if (v)
				this.generalWord |= 0x400;
			else
				this.generalWord &= ~0x400;
		}

		// The user's preferred UI layout
		get uiLayout()
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			return this.getByte(addr);
		}
		set uiLayout(v)
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			if (!Number.isInt(v)) return;
			if (v < 0 || v >= 4) return;
			this.putByte(addr, v);
		}

		// Maximum optimized tiles to draw past the boundaries of the viewport.
		// The engine may cull tiles past this margin.
		get maxTilePadding()
		{
			var addr = StorageUnit.makePointer(0x2, 0x0);
			return this.getWord(addr);
		}
		set maxTilePadding(v)
		{
			var addr = StorageUnit.makePointer(0x1, 0x0);
			if (!Number.isInt(v)) return;
			v = Math.min(v, 4096);
			this.putWord(addr, v);
		}
	};

	setInterval(()=>{
		Array.from(object_internals.values()).forEach((v)=>{
			if ("refresh" in v)
				v.refresh();
		});
	}, 100);
})();