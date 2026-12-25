const mongoose = require('mongoose');
const { Schema } = mongoose;
const userSchema = new Schema({ id: {type:String,unique:true,required:true}, username:{type:String,required:true}, usernameKey:{type:String,unique:true,required:true}, email:{type:String,unique:true,required:true}, password_hash:{type:String,required:true,select:false} },{timestamps:true});
const messageSchema = new Schema({ id:String, role:{type:String,enum:['user','assistant']},text:String,stockData:Schema.Types.Mixed,docInfo:Schema.Types.Mixed,timestamp:Date },{_id:false});
const sessionSchema = new Schema({id:{type:String,unique:true,required:true},user_id:{type:String,index:true,required:true},persona:{type:String,enum:['assistant','financial','coder','concise'],default:'assistant',index:true},title:String,messages:[messageSchema]},{timestamps:{createdAt:'created_at',updatedAt:'updated_at'}});
sessionSchema.index({user_id:1,updated_at:-1});
const docSchema = new Schema({id:{type:String,unique:true,required:true},user_id:{type:String,index:true,required:true},session_id:String,originalName:String,text:String,type:String,charCount:Number},{timestamps:true});
const User=mongoose.model('User',userSchema), Session=mongoose.model('Session',sessionSchema), Document=mongoose.model('Document',docSchema);
async function connect(){if(!process.env.MONGODB_URI)throw Error('MONGODB_URI is required');await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});await Promise.all([User.init(),Session.init(),Document.init()]);}
module.exports={connect,User,Session,Document,mongoose};