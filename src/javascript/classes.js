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
		A Game is a special StorageUnit that contains the base
		structure of data.
	*/
	Game = class extends StorageUnit
	{
		
		// A selection of 2 characters.
		static CharacterID = Object.freeze({
			
			/*
				Ty - Codex Technician
				
				Versed in technology, iteration, and social literature,
				Ty's goal towards bringing the interworlds together,
				and has the ability to identify weaknesses.
			*/
			TY: 0,
			
			/*
				Fluffy - Blue Hopper
				
				Capable of bouncing up high, locking onto his enemies,
				and attracting new friends, Fluffy has a persona that
				puts some of his foes in a daze, making them forget
				about attacking.
			*/
			FLUFFY: 1
			
		});
		
		// The currency type to use when purchasing or selling.
		static CurrencyType = Object.freeze({
			
			// This currency exchange is generally reserved for
			// purchasing common items. It can be earned by playing
			// the game.
			COINS: 0,
			
			// Diamonds are usually only earned through giveaways,
			// events, or as a reward for completing quests.
			DIAMONDS: 1,
			
			// Earned whenever a new level is gained.
			JAVA_POINTS: 2
			
		});
		
		// An identifier to an upgradable stat.
		static StatID = Object.freeze({
			HEALTH: 0,
			MANA: 1,
			STAMINA: 2,
			SPEED: 3,
			CHARISMA: 4,
			LUCK: 5,
			INTELLIGENCE: 6,
			STRENGTH: 7
		});
		
		// A condition that affects the player
		static StatusAilment = Object.freeze({
			
			// Inflicted when the player's HEALTH is zero. It can
			// only be removed if the player has obtained a
			// Lightning Revive.
			DECAPITATED: 0,
			
			// Inflicted when the player is attacked by a poisonous
			// enemy. Player takes more damage for every turn.
			// This effect can be removed using an Antidote.
			POISONED: 1,
			
			// Inflicted when the player is exposed to extreme heat
			// or a fire attack. Player takes more damage for every
			// turn. This effect can be removed using an Ice Pack.
			BURNING: 2,
			
			// Inflicted when the player is blinded. Player may
			// miss every attack, and can not see beyond 2 tiles.
			BLINDED: 3,
			
			// Inflicted when the player is exposed to lightning
			// and is not wearing a lightning-resistant wearable.
			// A lightning rod also nullifies this effect.
			// Player may be unable to attack in this state.
			PARALYZED: 4,
			
			// Causes the player to attack oneself, an ally, or
			// avoid attacking altogether.
			DAZED: 5,
			
			// Causes the character to attack without the player's
			// input, with the attack power dealing 10% more damage.
			// This effect prevents the use of items.
			RAGE: 6,
			
			// This effect causes the player to enter DECAPITATED state
			// after a given number of turns. A counter is displayed
			// on top of the character's sprite image to indicate
			// the number of turns remaining. This effect cancels
			// if the player manages to defeat enemies during battle.
			CURSED: 7
		});
		
		// The engine model that the save data is stored from. Different
		// engines support different features.
		static EngineModel = Object.freeze({
			
			GODOT: 0,
			HTML5: 1,
			WINDOWS: 2,
			DOS: 3,
			LUA: 4
			
		});
		
		// A value corresponding to the color palette of a vintage
		// MS-DOS operating system's foreground color palette.
		static ColorPalette = Object.freeze({
			BLACK: 0,
			DARK_BLUE: 1,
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
			WHITE: 15
		});
		
		static DifficultyLevel = Object.freeze({
			
			// Easiest difficulty. Players can save wherever they
			// wish, whenever they like, can upgrade stats upon
			// save data creation, and will respawn from the
			// most recent Full Signal instead of the last
			// checked-in Inn.
			EASY: 0,
			
			// Modest difficulty. Players are limited to saving
			// during Inn check-ins, and respawn in the most recent
			// Inn check-in.
			MEDIUM: 1,
			
			// Best for expert gamers. Players can not save on certain
			// check-ins, and will only respawn where they have last
			// saved their data. In addition, every time a player dies,
			// all items are removed, and stat upgrades are reset.
			HARD: 2
			
		});
		
		constructor(metadata)
		{
			super();
			
			// Initialize stats
			for (var i=0; i<8; i++)
			{
				this.setStat(i, 10);
			}
			
			if (typeof(metadata) != "object") metadata = {};
			var character = metadata.characterSelection;
			var difficulty = metadata.difficulty;
			
			this.characterSelection = character;
			var addr = StorageUnit.makePointer(4, 0);
			this.putWord(addr, difficulty);
		}
		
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
			this.putWord(2n);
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
		
		// Returns a randomized Crypto RSA value that identifies
		// the save file. This uses crypto.subtle to generate the
		// key necessary for encryption. In an online context,
		// the Game may need to encrypt the save data when sending
		// it as a file upload.
		get rsa()
		{
			var wg = this.getByte(8n);
			var buffer = null;
			if ((wg & 0x1) == 0)
				buffer = this.getSlice(8n, 32);
			else
			{
				// Generate a new rsa, to be used later.
				var array = new Uint8Array(32);
				crypto.getRandomValues(array);
				buffer = array.buffer;
				this.putSlice(8n, buffer);
			}
			return buffer;
		}
		
		// This value is specified upon construction.
		get characterSelection()
		{
			var gw = this.generalWord;
			var p = (gw & 0x1);
			if (p == 0)
				return Game.CharacterID.TY;
			return Game.CharacterID.FLUFFY;
		}
		set characterSelection(v)
		{
			var gw = this.generalWord;
			if (v == Game.CharacterID.TY)
			{
				gw &= ~0x1;
			}
			else if (v == Game.CharacterID.FLUFFY)
			{
				gw |= 0x1;
			}
			this.generalWord = gw;
		}
		
		// Reads the stat value from memory.
		getStat(id)
		{
			if (typeof(id) != "number") return 0;
			if (Number.isNaN(id)) return 0;
			if (id < 0 || id >= 8) return 0;
			var offset = BigInt(id) * 2n + 40n;
			return this.getWord(offset);
		}
		
		// Writes the stat value into the game's memory.
		setStat(id, v)
		{
			if (typeof(id) != "number") return;
			if (Number.isNaN(id)) return;
			if (id < 0 || id >= 8) return;
			if (typeof(v) != "number") return;
			if (Number.isNaN(v)) return;
			v = Math.floor(v) & 0xFFFF;
			var offset = BigInt(id) * 2n + 40n;
			this.putWord(offset, v);
		}
	};
})();