require('dotenv').config();
const express=require('express'),cors=require('cors'),helmet=require('helmet'),rateLimit=require('express-rate-limit'),multer=require('multer'),bcrypt=require('bcryptjs'),path=require('path'),fs=require('fs/promises'),os=require('os');
const {randomUUID}=require('crypto');
const {connect,User,Session,Document,mongoose}=require('./db/init');
const {secret,issueToken,requireAuth}=require('./middleware/auth');
const {parseDocument}=require('./services/docParser');
const {analyzeStock}=require('./services/stockAnalyzer');
const {generateAiResponse}=require('./services/aiService');
const app=express();
const origins=(process.env.CORS_ORIGINS||'http://localhost:5173').split(',').map(x=>x.trim()).filter(Boolean);
app.use(helmet(),cors({origin:(origin,cb)=>cb(null,!origin||origins.includes(origin)),methods:['GET','POST','DELETE'],allowedHeaders:['Content-Type','Authorization']}));
app.use(express.json({limit:'64kb'}));
app.use('/api',rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false}));
const authLimit=rateLimit({windowMs:15*60000,limit:15,standardHeaders:true,legacyHeaders:false});
const costly=rateLimit({windowMs:60000,limit:10,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>req.user.id});
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const clean=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
const account=u=>({id:u.id,username:u.username,email:u.email});
const owned=req=>({id:req.params.id,user_id:req.user.id});
const notFound=res=>res.status(404).json({error:'Session not found'});
const upload=multer({dest:os.tmpdir(),limits:{fileSize:10*1024*1024,files:1},fileFilter:(req,file,cb)=>{const ext=path.extname(file.originalname).toLowerCase();cb(null,['.pdf','.docx','.txt','.csv'].includes(ext));}});
app.post('/api/auth/register',authLimit,route(async(req,res)=>{
 const username=clean(req.body.username,60),email=clean(req.body.email,254).toLowerCase(),password=req.body.password;
 if(!/^[a-zA-Z0-9_.-]{3,60}$/.test(username)||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<10||Buffer.byteLength(password)>72)return res.status(400).json({error:'Use a 3–60 character username, valid email and password of 10–72 bytes.'});
 try{const u=await User.create({id:randomUUID(),username,usernameKey:username.toLowerCase(),email,password_hash:await bcrypt.hash(password,12)});res.status(201).json({token:issueToken(u),user:account(u)});}catch(e){if(e.code===11000)return res.status(409).json({error:'Username or email already registered'});throw e;}
}));
app.post('/api/auth/login',authLimit,route(async(req,res)=>{
 const username=clean(req.body.username,254).toLowerCase(),password=req.body.password;
 if(!username||typeof password!=='string'||Buffer.byteLength(password)>72)return res.status(400).json({error:'Username and password required.'});
 const u=await User.findOne(username.includes('@')?{email:username}:{usernameKey:username}).select('+password_hash');
 if(!u||!await bcrypt.compare(password,u.password_hash))return res.status(401).json({error:'Invalid credentials'});
 res.json({token:issueToken(u),user:account(u)});
}));
app.get('/api/auth/me',requireAuth,route(async(req,res)=>{const u=await User.findOne({id:req.user.id});if(!u)return res.status(401).json({error:'Account not found'});res.json({user:account(u)});}));
app.get('/api/health',(req,res)=>res.status(mongoose.connection.readyState===1?200:503).json({status:mongoose.connection.readyState===1?'online':'unavailable',database:'MongoDB'}));
app.get('/api/sessions',requireAuth,route(async(req,res)=>{const persona=clean(req.query.persona,20)||'assistant';const personaFilter=persona==='assistant'?{$or:[{persona:'assistant'},{persona:{$exists:false}}]}:{persona};const sessions=await Session.find({user_id:req.user.id,...personaFilter}).select('-messages -_id -__v').sort({updated_at:-1}).limit(100).lean();res.json({sessions});}));
app.post('/api/sessions',requireAuth,route(async(req,res)=>{const persona=clean(req.body.persona,20)||'assistant';if(!['assistant','financial','coder','concise'].includes(persona))return res.status(400).json({error:'Invalid AXON persona'});const s=await Session.create({id:randomUUID(),user_id:req.user.id,persona,title:clean(req.body.title,80)||'New Chat',messages:[]});res.status(201).json({id:s.id,title:s.title,persona,created_at:s.created_at});}));
app.get('/api/sessions/:id',requireAuth,route(async(req,res)=>{const s=await Session.findOne(owned(req)).lean();if(!s)return notFound(res);res.json({messages:s.messages,persona:s.persona||'assistant'});}));
app.delete('/api/sessions/:id',requireAuth,route(async(req,res)=>{const s=await Session.findOneAndDelete(owned(req));if(!s)return notFound(res);await Document.deleteMany({session_id:s.id,user_id:req.user.id});res.json({message:'Session deleted'});}));
app.delete('/api/sessions/:id/clear',requireAuth,route(async(req,res)=>{const s=await Session.findOneAndUpdate(owned(req),{$set:{messages:[],title:'New Chat'}});if(!s)return notFound(res);await Document.deleteMany({session_id:s.id,user_id:req.user.id});res.json({message:'Chat cleared'});}));
app.post('/api/document/upload',requireAuth,costly,upload.single('file'),route(async(req,res)=>{
 if(!req.file)return res.status(400).json({error:'Upload a PDF, DOCX, TXT or CSV file.'});
 try{const session_id=clean(req.body.session_id,70)||null;if(session_id&&!await Session.exists({id:session_id,user_id:req.user.id}))return notFound(res);
 const bytes=await fs.readFile(req.file.path);const ext=path.extname(req.file.originalname).toLowerCase();
 if((ext==='.pdf'&&!bytes.subarray(0,5).equals(Buffer.from('%PDF-')))||(ext==='.docx'&&!bytes.subarray(0,2).equals(Buffer.from('PK')))||(['.txt','.csv'].includes(ext)&&bytes.includes(0)))return res.status(400).json({error:'File contents do not match its extension'});
 const parsed=await parseDocument(req.file.path,req.file.originalname);
 const d=await Document.create({id:randomUUID(),user_id:req.user.id,session_id,originalName:path.basename(req.file.originalname),...parsed});
 res.json({id:d.id,filename:d.originalName,charCount:d.charCount,type:d.type,preview:d.text.slice(0,300)});
 }finally{await fs.unlink(req.file.path).catch(()=>{});}
}));
app.get('/api/stock/analyze',requireAuth,costly,route(async(req,res)=>{const symbol=clean(req.query.symbol,15).toUpperCase();if(!/^[A-Z0-9.^=-]{1,15}$/.test(symbol))return res.status(400).json({error:'Invalid ticker'});res.json(await analyzeStock(symbol));}));
app.post('/api/chat',requireAuth,costly,route(async(req,res)=>{
 const message=clean(req.body.message,8000);if(!message)return res.status(400).json({error:'Message required'});
 if(!process.env.OPENROUTER_API_KEY)return res.status(503).json({error:'AI provider is not configured'});
 const id=clean(req.body.session_id,70);let session=id?await Session.findOne({id,user_id:req.user.id}):null;
 if(id&&!session)return notFound(res);
 const persona=clean(req.body.persona,20)||'assistant';if(!['assistant','financial','coder','concise'].includes(persona))return res.status(400).json({error:'Invalid AXON persona'});if(!session)session=await Session.create({id:randomUUID(),user_id:req.user.id,persona,title:message.slice(0,40),messages:[]});else if((session.persona||'assistant')!==persona)return res.status(409).json({error:'This chat belongs to another persona. Open it from that persona workspace.'});
 const docId=clean(req.body.doc_context?.id,70);const doc=docId?await Document.findOne({id:docId,user_id:req.user.id}):null;
 if(docId&&!doc)return res.status(404).json({error:'Document not found'});
 if(doc)await Document.updateOne({id:doc.id,user_id:req.user.id},{$set:{session_id:session.id}});
 const symbol=clean(req.body.stock_symbol,15).toUpperCase();let stockContext=null;
 if(symbol&&/^[A-Z0-9.^=-]{1,15}$/.test(symbol)){try{stockContext=await analyzeStock(symbol);}catch{/* AI can still answer without stock data */}}
 const history=session.messages.slice(-12).map(m=>({role:m.role,text:m.text}));
 const reply=await generateAiResponse({message,history,docContext:doc,stockContext,persona:clean(req.body.persona,20)||'assistant'});
 const now=new Date();const messages=[{id:randomUUID(),role:'user',text:message,docInfo:doc?{filename:doc.originalName}:null,timestamp:now},{id:randomUUID(),role:'assistant',text:reply,stockData:stockContext,timestamp:new Date()}];
 const updated=await Session.findOneAndUpdate({id:session.id,user_id:req.user.id},{$push:{messages:{$each:messages,$slice:-200}}});
 if(!updated)return notFound(res);res.json({reply,session_id:session.id,stock_analysis:stockContext,doc_attached:doc?.originalName||null});
}));
app.use((err,req,res,next)=>{console.error('Request failed:',err.name);res.status(err instanceof multer.MulterError?400:500).json({error:err instanceof multer.MulterError?'Upload rejected':'Request failed. Try again.'});});
async function start(){secret();await connect();const port=process.env.PORT||5000;app.listen(port,'0.0.0.0',()=>console.log('AXON API listening on '+port));}
if(require.main===module)start().catch(e=>{console.error(e.message);process.exit(1);});
module.exports={app,start};